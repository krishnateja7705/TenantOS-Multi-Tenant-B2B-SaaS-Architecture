// Local demo only: creates new, isolated records; never changes existing accounts.
import 'dotenv/config';
import { randomBytes } from 'node:crypto';
import bcrypt from 'bcryptjs';
import prisma from '../src/config/database.js';

const suffix = randomBytes(3).toString('hex');
const password = () => randomBytes(15).toString('base64url');
const credentials = [];
const makeUser = async (tx, name, email, isSuperAdmin=false) => {
  const pass=password();
  const u=await tx.user.create({data:{name,email,passwordHash:await bcrypt.hash(pass,12),isSuperAdmin}});
  credentials.push({role:isSuperAdmin?'Super Admin':name,email,password:pass});
  return u;
};
try {
  await prisma.$transaction(async tx=>{
    await makeUser(tx,'Platform Reviewer','platform-'+suffix+'@tenantos.test',true);
    for(const [key,company,industry,work] of [
      ['nova','TechNova Studio','Software development',['Client portal','API integration','Quality assurance']],
      ['fin','FinCore Advisory','Business services',['Client onboarding','Reporting workspace','Internal review']]
    ]) {
      const o=await tx.organization.create({data:{name:company+' (Demo '+suffix+')',slug:key+'-'+suffix,industry}});
      const a=await makeUser(tx,company+' Admin',key+'-admin-'+suffix+'@tenantos.test');
      const e=await makeUser(tx,company+' Employee',key+'-employee-'+suffix+'@tenantos.test');
      const d=await tx.department.create({data:{organizationId:o.id,name:'Operations',description:'Core delivery team'}});
      const m=await tx.membership.create({data:{organizationId:o.id,userId:a.id,role:'TENANT_ADMIN',designation:'Workspace administrator'}});
      const member=await tx.membership.create({data:{organizationId:o.id,userId:e.id,departmentId:d.id,designation:'Team member'}});
      const projects=[];
      for(let i=0;i<work.length;i++)projects.push(await tx.project.create({data:{organizationId:o.id,name:work[i],status:['IN_PROGRESS','PLANNING','COMPLETED'][i],priority:['HIGH','MEDIUM','LOW'][i],description:'Fictional project for local demonstration'}}));
      for(let i=0;i<6;i++)await tx.task.create({data:{organizationId:o.id,projectId:projects[i%3].id,assigneeId:i%2?member.id:m.id,title:['Review requirements','Implement core workflow','Prepare test cases','Validate data access','Document progress','Review results'][i],priority:['HIGH','MEDIUM','LOW'][i%3],status:['TODO','IN_PROGRESS','REVIEW','COMPLETED','COMPLETED','IN_PROGRESS'][i]}});
      await tx.auditLog.create({data:{organizationId:o.id,userId:a.id,action:'DEMO_WORKSPACE_CREATED',entity:'Organization',entityId:o.id}});
    }
  },{timeout:30000});
  console.log('Demo workspaces created. Keep these temporary local-only credentials private:');
  console.table(credentials);
} catch(e){console.error('Demo creation failed:', e.message);process.exitCode=1}
finally {await prisma.$disconnect()}
