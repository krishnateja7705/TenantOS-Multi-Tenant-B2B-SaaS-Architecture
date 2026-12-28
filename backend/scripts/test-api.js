// Runs against a locally running API and its configured DATABASE_URL.
// Creates uniquely named disposable test organizations, then removes only those fixtures.
import 'dotenv/config';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import bcrypt from 'bcryptjs';
import prisma from '../src/config/database.js';

const base=process.env.TEST_API_URL || 'http://127.0.0.1:5000/api';
const suffix=randomBytes(6).toString('hex');
const password=randomBytes(18).toString('base64url');
const email=key=>'test-'+key+'-'+suffix+'@tenantos.test';
const orgIds=[];
const userIds=[];
let passed=0;
async function check(name,path,method='GET',token,body,expected=200){
  const r=await fetch(base+path,{method,headers:{...(token?{Authorization:'Bearer '+token}:{}),...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{})});
  const result=r.status===204?null:await r.json();
  assert.equal(r.status,expected,name+' — '+(result?.message||'unexpected HTTP status'));
  console.log('PASS',name,'HTTP',r.status);passed++;
  return result;
}
async function register(key){
  const r=await check('Register tenant '+key,'/auth/register','POST',null,{name:'Test '+key,email:email(key),password,organizationName:'Temporary test '+key+' '+suffix},201);
  orgIds.push(r.organization.id);userIds.push(r.user.id);return r;
}
let failure;
try{
  await check('Health','/health');
  const a=await register('a'), b=await register('b');
  const aa=await check('Valid administrator login','/auth/login','POST',null,{email:email('a'),password});
  assert.equal(aa.user.role,'TENANT_ADMIN');
  await check('Wrong password rejected','/auth/login','POST',null,{email:email('a'),password:'wrong'},401);
  await check('Duplicate email rejected','/auth/register','POST',null,{name:'Test A',email:email('a'),password,organizationName:'Duplicate'},409);
  await check('No token rejected','/auth/me','GET',null,null,401);
  await check('Invalid token rejected','/auth/me','GET','invalid',null,401);
  const me=await check('Valid token accepted','/auth/me','GET',aa.token);assert.equal(me.user.organizationId,a.organization.id);
  await check('Tenant cannot access platform administration','/workspace/organizations','GET',a.token,null,403);
  const d=await check('Create department','/workspace/departments','POST',a.token,{name:'Engineering'},201);
  const bd=await check('Create tenant B department','/workspace/departments','POST',b.token,{name:'Private'},201);
  await check('Update department','/workspace/departments/'+d.id,'PATCH',a.token,{description:'Delivery'});
  await check('Cross-tenant department edit rejected','/workspace/departments/'+bd.id,'PATCH',a.token,{name:'Forbidden'},404);
  await check('Cross-tenant employee department rejected','/workspace/members','POST',a.token,{name:'Blocked',email:email('blocked'),password,departmentId:bd.id},404);
  const employee=await check('Create employee','/workspace/members','POST',a.token,{name:'Test Employee',email:email('employee'),password,departmentId:d.id},201);userIds.push(employee.user.id);
  assert.equal(employee.role,'EMPLOYEE');assert.ok(!('passwordHash' in employee.user));
  await check('Create project with injected tenant rejected','/workspace/projects','POST',a.token,{name:'Forbidden',organizationId:b.organization.id},400);
  const bEmployee=await check('Create tenant B employee','/workspace/members','POST',b.token,{name:'Private Employee',email:email('bemployee'),password,departmentId:bd.id},201);userIds.push(bEmployee.user.id);
  await check('Reject reverse project dates','/workspace/projects','POST',a.token,{name:'Invalid dates',startDate:'2027-02-02',dueDate:'2027-01-01'},400);
  const p=await check('Create project','/workspace/projects','POST',a.token,{name:'Portal'},201);
  const pb=await check('Create private tenant B project','/workspace/projects','POST',b.token,{name:'Private B'},201);
  const list=await check('Tenant A project list','/workspace/projects','GET',a.token);assert.ok(list.some(x=>x.id===p.id)&&!list.some(x=>x.id===pb.id));
  await check('Cross-tenant read blocked','/workspace/projects/'+pb.id,'GET',a.token,null,404);
  await check('Cross-tenant update blocked','/workspace/projects/'+pb.id,'PATCH',a.token,{name:'Bad'},404);
  await check('Cross-tenant task project rejected','/workspace/tasks','POST',a.token,{title:'Bad task',projectId:pb.id},404);
  const tb=await check('Create tenant B task','/workspace/tasks','POST',b.token,{title:'Private task',projectId:pb.id},201);
  await check('Cross-tenant assignee rejected','/workspace/tasks','POST',a.token,{title:'Bad assignee',projectId:p.id,assigneeId:bEmployee.id},404);
  const t=await check('Assign task to employee','/workspace/tasks','POST',a.token,{title:'Build portal',projectId:p.id,assigneeId:employee.id},201);
  const other=await check('Create unassigned task','/workspace/tasks','POST',a.token,{title:'Unassigned',projectId:p.id},201);
  await check('Reject deletion of project with tasks','/workspace/projects/'+p.id,'DELETE',a.token,null,409);
  const emp=await check('Employee login','/auth/login','POST',null,{email:email('employee'),password});assert.equal(emp.user.role,'EMPLOYEE');
  const tasks=await check('Employee task list','/workspace/tasks','GET',emp.token);assert.deepEqual(tasks.map(x=>x.id),[t.id]);
  await check('Employee cannot create projects','/workspace/projects','POST',emp.token,{name:'Forbidden'},403);
  await check('Employee cannot read another tenant task','/workspace/tasks/'+tb.id,'GET',emp.token,null,404);
  await check('Employee cannot edit unassigned task','/workspace/tasks/'+other.id,'PATCH',emp.token,{status:'COMPLETED'},404);
  await check('Employee cannot change task title','/workspace/tasks/'+t.id,'PATCH',emp.token,{title:'Forbidden'},400);
  await check('Employee updates assigned task','/workspace/tasks/'+t.id,'PATCH',emp.token,{status:'COMPLETED'});
  const task=await check('Task status persisted','/workspace/tasks/'+t.id,'GET',a.token);assert.equal(task.status,'COMPLETED');
  const dash=await check('Tenant dashboard','/workspace/dashboard','GET',a.token);assert.equal(dash.counts.completed,1);assert.equal(dash.counts.tasks,2);
  await check('Employee dashboard','/workspace/dashboard','GET',emp.token);
  const ownProjects=await check('Employee sees assigned projects only','/workspace/projects','GET',emp.token);assert.deepEqual(ownProjects.map(x=>x.id),[p.id]);
  const audit=await check('Tenant audit log','/workspace/audit','GET',a.token);assert.ok(audit.some(x=>x.action==='TASK_UPDATED'));
  await check('Deactivate employee membership','/workspace/members/'+employee.id,'PATCH',a.token,{isActive:false});
  await check('Inactive membership token rejected','/auth/me','GET',emp.token,null,403);
  await check('Inactive membership login denied','/auth/login','POST',null,{email:email('employee'),password},403);
  const su=await prisma.user.create({data:{name:'Temporary test platform admin',email:email('super'),passwordHash:await bcrypt.hash(password,12),isSuperAdmin:true}});userIds.push(su.id);
  const sa=await check('Super admin login','/auth/login','POST',null,{email:email('super'),password});assert.equal(sa.user.role,'SUPER_ADMIN');
  await check('Super admin dashboard','/workspace/dashboard','GET',sa.token);
  const orgs=await check('Super admin organization list','/workspace/organizations','GET',sa.token);assert.ok(orgs.some(x=>x.id===a.organization.id)&&orgs.some(x=>x.id===b.organization.id));
  await check('Suspend tenant','/workspace/organizations/'+a.organization.id,'PATCH',sa.token,{status:'SUSPENDED'});
  await check('Suspended tenant token rejected','/auth/me','GET',a.token,null,403);
  await check('Suspended tenant login rejected','/auth/login','POST',null,{email:email('a'),password},403);
  await check('Reactivate tenant','/workspace/organizations/'+a.organization.id,'PATCH',sa.token,{status:'ACTIVE'});
  await check('Tenant access restored','/auth/me','GET',a.token);
  await check('Delete task','/workspace/tasks/'+t.id,'DELETE',a.token,null,204);
  await check('Delete other task','/workspace/tasks/'+other.id,'DELETE',a.token,null,204);
  await check('Delete empty project','/workspace/projects/'+p.id,'DELETE',a.token,null,204);
}catch(e){failure=e;console.error('FAIL:',e.message)}
finally{
  try{
    // Also recover records created if a response failed after a successful write.
    const fixtures=await prisma.organization.findMany({where:{name:{endsWith:' '+suffix},slug:{not:''}},select:{id:true}});
    for(const f of fixtures)if(!orgIds.includes(f.id))orgIds.push(f.id);
    const users=await prisma.user.findMany({where:{email:{endsWith:'-'+suffix+'@tenantos.test'}},select:{id:true}});
    for(const u of users)if(!userIds.includes(u.id))userIds.push(u.id);
    await prisma.$transaction(async tx=>{
      await tx.auditLog.deleteMany({where:{OR:[{organizationId:{in:orgIds}},{userId:{in:userIds}}]}});
      await tx.task.deleteMany({where:{organizationId:{in:orgIds}}});
      await tx.project.deleteMany({where:{organizationId:{in:orgIds}}});
      await tx.membership.deleteMany({where:{organizationId:{in:orgIds}}});
      await tx.department.deleteMany({where:{organizationId:{in:orgIds}}});
      await tx.organization.deleteMany({where:{id:{in:orgIds}}});
      await tx.user.deleteMany({where:{id:{in:userIds}}});
    });
    console.log('Disposable test fixtures removed.');
  }catch(e){console.error('Test cleanup failed:',e.message);failure ||= e}
  await prisma.$disconnect();
}
console.log(passed+' API checks passed.');
if(failure)process.exitCode=1;
