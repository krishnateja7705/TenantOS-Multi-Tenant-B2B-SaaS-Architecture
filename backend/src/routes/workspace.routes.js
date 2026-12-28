import { Router } from 'express';
import { z } from 'zod';
import bcrypt from 'bcryptjs';
import prisma from '../config/database.js';
import { authenticate, authorize } from '../middleware/auth.middleware.js';

const router = Router();
const admin = authorize('TENANT_ADMIN');
const tenant = authorize('TENANT_ADMIN', 'EMPLOYEE');
const platform = authorize('SUPER_ADMIN');
const id = z.string().uuid();
const name = z.string().trim().min(2).max(120);
const description = z.string().trim().max(2000).optional();
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(v => {
  const d = new Date(v);
  return Number.isFinite(+d) && d.toISOString().slice(0,10) === v;
}).transform(v => new Date(v + 'T00:00:00.000Z')).nullable().optional();
const priority = z.enum(['LOW', 'MEDIUM', 'HIGH', 'URGENT']);
const projectStatus = z.enum(['PLANNING', 'IN_PROGRESS', 'COMPLETED', 'ON_HOLD']);
const taskStatus = z.enum(['TODO', 'IN_PROGRESS', 'REVIEW', 'COMPLETED']);
const departmentSchema = z.object({ name, description }).strict();
const projectSchema = z.object({
  name, description, status: projectStatus.optional(), priority: priority.optional(),
  startDate: date, dueDate: date,
}).strict();
const taskSchema = z.object({
  title: name, description, projectId: id, assigneeId: id.nullable().optional(),
  status: taskStatus.optional(), priority: priority.optional(), dueDate: date,
}).strict();
const memberSchema = z.object({
  name, email: z.string().trim().email().max(254).transform(v => v.toLowerCase()),
  password: z.string().min(12).max(72).refine(v => Buffer.byteLength(v) <= 72),
  designation: z.string().trim().max(120).optional(),
  departmentId: id.nullable().optional(),
}).strict();
const memberUpdate = z.object({
  designation: z.string().trim().max(120).optional(),
  departmentId: id.nullable().optional(), isActive: z.boolean().optional(),
}).strict();
const userSelect = { id: true, name: true, email: true, isActive: true };
const memberInclude = { user: { select: userSelect }, department: { select: { id: true, name: true } } };
const taskInclude = { project: { select: { id: true, name: true } }, assignee: { select: { id: true, user: { select: { name: true } } } } };
const org = req => req.user.organizationId;
const scope = req => ({ organizationId: org(req) });
function fail(status, message) {
  const e = new Error(message); e.status = status; throw e;
}
function parse(schema, input) {
  const parsed = schema.safeParse(input);
  if (!parsed.success) fail(400, parsed.error.issues.map(x => (x.path.join('.') || 'Request') + ': ' + x.message).join('; '));
  return parsed.data;
}
function resourceId(req) { return parse(id, req.params.id); }
function nonempty(data) { if (!Object.keys(data).length) fail(400, 'No changes provided'); return data; }
async function scoped(tx, model, req, targetId, extra = {}) {
  const record = await tx[model].findFirst({ where: { ...scope(req), id: targetId, ...extra } });
  if (!record) fail(404, 'Record not found in this workspace');
  return record;
}
async function log(tx, req, action, entity, entityId, organizationId = org(req)) {
  await tx.auditLog.create({ data: { organizationId, userId: req.user.id, action, entity, entityId } });
}
function taskWhere(req) { return { ...scope(req), ...(req.user.role === 'EMPLOYEE' ? { assigneeId: req.user.membershipId } : {}) }; }
function projectWhere(req) { return { ...scope(req), ...(req.user.role === 'EMPLOYEE' ? { tasks: { some: { assigneeId: req.user.membershipId } } } : {}) }; }
function checkDates(data) {
  if (data.startDate && data.dueDate && +data.startDate > +data.dueDate) fail(400, 'Due date must not precede start date');
}
async function validateTaskLinks(tx, req, data) {
  await scoped(tx, 'project', req, data.projectId);
  if (data.assigneeId) await scoped(tx, 'membership', req, data.assigneeId, { isActive: true, user: { isActive: true } });
}

router.use(authenticate);

router.get('/dashboard', async (req, res) => {
  if (req.user.role === 'SUPER_ADMIN') {
    const [organizations, active, members, projects, recent] = await Promise.all([
      prisma.organization.count(), prisma.organization.count({where:{status:'ACTIVE'}}),
      prisma.membership.count({where:{isActive:true}}), prisma.project.count(),
      prisma.organization.findMany({orderBy:{createdAt:'desc'},take:5,include:{_count:{select:{memberships:true,projects:true}}}}),
    ]);
    return res.json({counts:{organizations,active,suspended:organizations-active,members,projects},recent});
  }
  const [organization, members, departments, projects, tasks, groups, recent, activity] = await Promise.all([
    prisma.organization.findUnique({where:{id:org(req)},select:{id:true,name:true,industry:true,status:true}}),
    req.user.role === 'TENANT_ADMIN' ? prisma.membership.count({where:{...scope(req),isActive:true}}) : Promise.resolve(null),
    req.user.role === 'TENANT_ADMIN' ? prisma.department.count({where:scope(req)}) : Promise.resolve(null),
    prisma.project.count({where:projectWhere(req)}),
    prisma.task.count({where:taskWhere(req)}),
    prisma.task.groupBy({by:['status'],where:taskWhere(req),_count:{_all:true}}),
    prisma.project.findMany({where:projectWhere(req),orderBy:{createdAt:'desc'},take:5,select:{id:true,name:true,status:true,priority:true,dueDate:true}}),
    req.user.role === 'TENANT_ADMIN' ? prisma.auditLog.findMany({where:scope(req),orderBy:{createdAt:'desc'},take:6,select:{id:true,action:true,entity:true,createdAt:true,user:{select:{name:true}}}}) : Promise.resolve([]),
  ]);
  const statuses = Object.fromEntries(groups.map(g=>[g.status,g._count._all]));
  res.json({organization,counts:{members,departments,projects,tasks,completed:statuses.COMPLETED||0,pending:tasks-(statuses.COMPLETED||0)},statuses,recent,activity});
});

router.get('/organizations', platform, async (req,res)=>{
  res.json(await prisma.organization.findMany({orderBy:{createdAt:'desc'},include:{_count:{select:{memberships:true,projects:true,tasks:true}}}}));
});
router.patch('/organizations/:id', platform, async (req,res)=>{
  const target = resourceId(req);
  const data = parse(z.object({status:z.enum(['ACTIVE','SUSPENDED'])}).strict(),req.body);
  const result = await prisma.$transaction(async tx=>{
    const old = await tx.organization.findUnique({where:{id:target}});
    if (!old) fail(404,'Organization not found');
    const updated = await tx.organization.update({where:{id:target},data});
    await log(tx,req,'ORGANIZATION_'+data.status,'Organization',target,target);
    return updated;
  });
  res.json(result);
});

router.get('/departments', admin, async (req,res)=>{
  res.json(await prisma.department.findMany({where:scope(req),orderBy:{name:'asc'},include:{_count:{select:{members:true}}}}));
});
router.post('/departments', admin, async (req,res)=>{
  const data = parse(departmentSchema,req.body);
  const result = await prisma.$transaction(async tx=>{
    const record = await tx.department.create({data:{...data,...scope(req)}});
    await log(tx,req,'DEPARTMENT_CREATED','Department',record.id); return record;
  }); res.status(201).json(result);
});
router.patch('/departments/:id', admin, async (req,res)=>{
  const target=resourceId(req),data=nonempty(parse(departmentSchema.partial(),req.body));
  res.json(await prisma.$transaction(async tx=>{
    await scoped(tx,'department',req,target);
    const record=await tx.department.update({where:{id_organizationId:{id:target,...scope(req)}},data});
    await log(tx,req,'DEPARTMENT_UPDATED','Department',target);return record;
  }));
});
router.delete('/departments/:id',admin,async(req,res)=>{
  const target=resourceId(req);
  await prisma.$transaction(async tx=>{
    await scoped(tx,'department',req,target);
    if(await tx.membership.count({where:{...scope(req),departmentId:target}})) fail(409,'Move members to another department before deleting it');
    await tx.department.delete({where:{id_organizationId:{id:target,...scope(req)}}});
    await log(tx,req,'DEPARTMENT_DELETED','Department',target);
  });res.status(204).end();
});

router.get('/members',admin,async(req,res)=>{
  res.json(await prisma.membership.findMany({where:scope(req),include:memberInclude,orderBy:{joinedAt:'desc'}}));
});
router.post('/members',admin,async(req,res)=>{
  const {name,email,password,departmentId,designation}=parse(memberSchema,req.body);
  const passwordHash=await bcrypt.hash(password,12);
  const record=await prisma.$transaction(async tx=>{
    if(departmentId) await scoped(tx,'department',req,departmentId);
    if(await tx.user.findUnique({where:{email}})) fail(409,'Email already registered; use a new employee email');
    const user=await tx.user.create({data:{name,email,passwordHash}});
    const m=await tx.membership.create({data:{...scope(req),userId:user.id,departmentId,designation,role:'EMPLOYEE'},include:memberInclude});
    await log(tx,req,'EMPLOYEE_CREATED','Membership',m.id);return m;
  });res.status(201).json(record);
});
router.patch('/members/:id',admin,async(req,res)=>{
  const target=resourceId(req),data=nonempty(parse(memberUpdate,req.body));
  res.json(await prisma.$transaction(async tx=>{
    const m=await scoped(tx,'membership',req,target);
    if(m.role!=='EMPLOYEE') fail(403,'Only employee memberships can be modified here');
    if(data.departmentId) await scoped(tx,'department',req,data.departmentId);
    const updated=await tx.membership.update({where:{id_organizationId:{id:target,...scope(req)}},data,include:memberInclude});
    await log(tx,req,'EMPLOYEE_UPDATED','Membership',target);return updated;
  }));
});

router.get('/projects',tenant,async(req,res)=>{
  res.json(await prisma.project.findMany({where:projectWhere(req),orderBy:{createdAt:'desc'},include:{_count:{select:{tasks:{where:taskWhere(req)}}}}}));
});
router.get('/projects/:id',tenant,async(req,res)=>{
  const record=await prisma.project.findFirst({where:{...projectWhere(req),id:resourceId(req)}});
  if(!record) fail(404,'Project not found in this workspace');res.json(record);
});
router.post('/projects',admin,async(req,res)=>{
  const data=parse(projectSchema,req.body);checkDates(data);
  res.status(201).json(await prisma.$transaction(async tx=>{
    const record=await tx.project.create({data:{...data,...scope(req)}});
    await log(tx,req,'PROJECT_CREATED','Project',record.id);return record;
  }));
});
router.patch('/projects/:id',admin,async(req,res)=>{
  const target=resourceId(req),data=nonempty(parse(projectSchema.partial(),req.body));
  res.json(await prisma.$transaction(async tx=>{
    const old=await scoped(tx,'project',req,target);checkDates({...old,...data});
    const record=await tx.project.update({where:{id_organizationId:{id:target,...scope(req)}},data});
    await log(tx,req,'PROJECT_UPDATED','Project',target);return record;
  }));
});
router.delete('/projects/:id',admin,async(req,res)=>{
  const target=resourceId(req);
  await prisma.$transaction(async tx=>{
    await scoped(tx,'project',req,target);
    if(await tx.task.count({where:{...scope(req),projectId:target}})) fail(409,'Delete project tasks before deleting the project');
    await tx.project.delete({where:{id_organizationId:{id:target,...scope(req)}}});
    await log(tx,req,'PROJECT_DELETED','Project',target);
  });res.status(204).end();
});

router.get('/tasks',tenant,async(req,res)=>{
  res.json(await prisma.task.findMany({where:taskWhere(req),include:taskInclude,orderBy:{createdAt:'desc'}}));
});
router.get('/tasks/:id',tenant,async(req,res)=>{
  const record=await prisma.task.findFirst({where:{...taskWhere(req),id:resourceId(req)},include:taskInclude});
  if(!record) fail(404,'Task not found in this workspace');res.json(record);
});
router.post('/tasks',admin,async(req,res)=>{
  const data=parse(taskSchema,req.body);
  res.status(201).json(await prisma.$transaction(async tx=>{
    await validateTaskLinks(tx,req,data);
    const record=await tx.task.create({data:{...data,...scope(req)},include:taskInclude});
    await log(tx,req,'TASK_CREATED','Task',record.id);return record;
  }));
});
router.patch('/tasks/:id',tenant,async(req,res)=>{
  const target=resourceId(req);
  const isEmployee=req.user.role==='EMPLOYEE';
  const data=nonempty(parse(isEmployee ? z.object({status:taskStatus}).strict() : taskSchema.partial(),req.body));
  res.json(await prisma.$transaction(async tx=>{
    const old=await scoped(tx,'task',req,target,isEmployee?{assigneeId:req.user.membershipId}:{});
    if(!isEmployee && ('projectId' in data || 'assigneeId' in data)) await validateTaskLinks(tx,req,{...old,...data});
    const where={...taskWhere(req),id:target};
    const changed=await tx.task.updateMany({where,data});
    if(!changed.count) fail(404,'Task not found in this workspace');
    const record=await tx.task.findFirst({where:{...scope(req),id:target},include:taskInclude});
    await log(tx,req,'TASK_UPDATED','Task',target);return record;
  }));
});
router.delete('/tasks/:id',admin,async(req,res)=>{
  const target=resourceId(req);
  await prisma.$transaction(async tx=>{
    await scoped(tx,'task',req,target);
    await tx.task.deleteMany({where:{...scope(req),id:target}});
    await log(tx,req,'TASK_DELETED','Task',target);
  });res.status(204).end();
});
router.get('/audit',admin,async(req,res)=>{
  res.json(await prisma.auditLog.findMany({where:scope(req),orderBy:{createdAt:'desc'},take:100,select:{id:true,action:true,entity:true,entityId:true,createdAt:true,user:{select:{name:true}}}}));
});

export default router;
