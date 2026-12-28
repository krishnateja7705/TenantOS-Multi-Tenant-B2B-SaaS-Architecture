import { useEffect, useState, useCallback, useId, cloneElement } from 'react'
import { Activity, ArrowRight, Building2, CheckCircle2, CircleAlert, ClipboardList, FolderKanban, LayoutDashboard, LogOut, Menu, Plus, RefreshCw, Search, ShieldCheck, Users, Network, X, Pencil, Trash2, Layers, ListChecks, CalendarDays, UserRound } from 'lucide-react'
import './App.css'

const sessionKey = 'tenantos-session-v1'
const statuses = ['TODO','IN_PROGRESS','REVIEW','COMPLETED']
const projectStatuses = ['PLANNING','IN_PROGRESS','COMPLETED','ON_HOLD']
const priorities = ['LOW','MEDIUM','HIGH','URGENT']
const label = value => String(value ?? '').replaceAll('_',' ').toLowerCase().replace(/\b\w/g, v=>v.toUpperCase())
const dateLabel = value => value ? new Intl.DateTimeFormat('en-IN',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'}).format(new Date(value)) : '—'
const dateInput = value => value ? String(value).slice(0,10) : ''
const initials = name => (name || 'User').split(/\s+/).slice(0,2).map(s=>s[0]?.toUpperCase()).join('')
const roleLabel = role => ({SUPER_ADMIN:'Platform admin',TENANT_ADMIN:'Tenant admin',EMPLOYEE:'Employee'})[role] || role
function readSession(){try{const s=JSON.parse(sessionStorage.getItem(sessionKey));return s?.token && s?.user ? s : null}catch{return null}}
async function request(path, token, method='GET', data) {
  const resp=await fetch('/api'+path,{method,headers:{...(token?{Authorization:'Bearer '+token}:{}),...(data!==undefined?{'Content-Type':'application/json'}:{})},...(data!==undefined?{body:JSON.stringify(data)}:{})})
  if(resp.status===204)return null
  const payload=await resp.json().catch(()=>null)
  if(!resp.ok){const err=new Error(payload?.message || 'Request failed (HTTP '+resp.status+'). Check the backend and try again.');err.status=resp.status;throw err}
  if(!payload)throw new Error('Unexpected server response. Check the backend.')
  return payload
}
function ErrorMessage({message}){return message?<div className="notice error" role="alert"><CircleAlert size={17}/><span>{message}</span></div>:null}
function Brand(){return <div className="brand"><div className="brand-mark"><Layers size={23}/></div><span>Tenant<span className="brand-accent">OS</span></span></div>}
function Badge({value}){return <span className={'status status-'+String(value).toLowerCase()}><i/>{label(value)}</span>}
function Field({label:caption,children}){const id=useId();return <div className="field"><label htmlFor={id}>{caption}</label>{cloneElement(children,{id})}</div>}
function Auth({onLogin}){
  const [mode,setMode]=useState('login')
  const [form,setForm]=useState({name:'',email:'',password:'',organizationName:'',industry:'',organizationId:''})
  const [organizations,setOrganizations]=useState([])
  const [error,setError]=useState('')
  const [busy,setBusy]=useState(false)
  const set=(k,v)=>setForm(prev=>({...prev,[k]:v}))
  async function submit(e){
    e.preventDefault();setBusy(true);setError('')
    try{
      const data=mode==='register'?{name:form.name,email:form.email,password:form.password,organizationName:form.organizationName,industry:form.industry}:{email:form.email,password:form.password,...(form.organizationId?{organizationId:form.organizationId}:{})}
      const result=await request('/auth/'+mode,null,'POST',data)
      if(result.requiresOrganization){setOrganizations(result.organizations);set('organizationId',result.organizations[0]?.id || '');return}
      onLogin({token:result.token,user:result.user,organization:result.organization || null})
    }catch(err){setError(err.message)}finally{setBusy(false)}
  }
  return <div className="auth-shell"><aside className="auth-visual"><Brand/><div className="auth-copy"><span className="eyebrow">MULTI-TENANT B2B WORKSPACE</span><h1>Every organization.<br/>Its own workspace.</h1><p>Manage people, projects and tasks in one platform, with access scoped to each organization.</p><div className="auth-diagram"><div className="diagram-head"><ShieldCheck size={21}/><span>TenantOS</span><span className="diagram-tag">Authenticated API</span></div><div className="diagram-line"/><div className="diagram-tenants">{['Organization A','Organization B','Organization C'].map((n,i)=><div key={n}><Building2 size={23}/><strong>{n}</strong><small>{['Employees','Projects','Tasks'][i]} · isolated</small></div>)}</div></div><div className="auth-features"><span><ShieldCheck size={16}/> Role-based access</span><span><CheckCircle2 size={16}/> Private tenant data</span></div></div><div className="auth-footer">Infotact Solutions · Web Development Internship</div></aside><main className="auth-main"><div className="auth-card"><div className="mobile-brand"><Brand/></div><span className="eyebrow">TENANTOS</span><h2>{mode==='login'?'Welcome back':'Create your workspace'}</h2><p>{mode==='login'?'Sign in to your organization.':'Register your organization and its administrator.'}</p><div className="auth-tabs"><button type="button" className={mode==='login'?'selected':''} onClick={()=>{setMode('login');setError('');setOrganizations([]);set('organizationId','')}}>Sign in</button><button type="button" className={mode==='register'?'selected':''} onClick={()=>{setMode('register');setError('');setOrganizations([]);set('organizationId','')}}>Register</button></div><form onSubmit={submit} className="form-grid">
    {mode==='register'&&<><Field label="Your name"><input required minLength={2} value={form.name} onChange={e=>set('name',e.target.value)} placeholder="Full name"/></Field><Field label="Organization name"><input required minLength={2} value={form.organizationName} onChange={e=>set('organizationName',e.target.value)} placeholder="Company name"/></Field><Field label="Industry (optional)"><input value={form.industry} onChange={e=>set('industry',e.target.value)} placeholder="Information Technology"/></Field></>}
    <Field label="Email address"><input required type="email" autoComplete="username" value={form.email} onChange={e=>{set('email',e.target.value);setOrganizations([]);set('organizationId','')}} placeholder="you@company.com"/></Field>
    <Field label="Password"><input required type="password" autoComplete={mode==='login'?'current-password':'new-password'} minLength={mode==='login'?1:12} maxLength={72} value={form.password} onChange={e=>set('password',e.target.value)} placeholder={mode==='register'?'At least 12 characters':'Enter password'}/></Field>
    {organizations.length>0&&<Field label="Choose organization"><select value={form.organizationId} onChange={e=>set('organizationId',e.target.value)}>{organizations.map(o=><option key={o.id} value={o.id}>{o.name}</option>)}</select></Field>}
    <ErrorMessage message={error}/><button className="primary full" disabled={busy}>{busy?'Please wait…':organizations.length?'Open workspace':mode==='login'?'Sign in':'Create organization'}<ArrowRight size={17}/></button>
  </form><p className="auth-small"><ShieldCheck size={15}/> Your access is validated by the backend.</p></div></main></div>
}
const navItems=[
  {key:'dashboard',text:'Overview',Icon:LayoutDashboard,roles:['SUPER_ADMIN','TENANT_ADMIN','EMPLOYEE']},
  {key:'organizations',text:'Organizations',Icon:Building2,roles:['SUPER_ADMIN']},
  {key:'departments',text:'Departments',Icon:Network,roles:['TENANT_ADMIN']},
  {key:'members',text:'Team members',Icon:Users,roles:['TENANT_ADMIN']},
  {key:'projects',text:'Projects',Icon:FolderKanban,roles:['TENANT_ADMIN','EMPLOYEE']},
  {key:'tasks',text:'Tasks',Icon:ClipboardList,roles:['TENANT_ADMIN','EMPLOYEE']},
  {key:'audit',text:'Activity log',Icon:Activity,roles:['TENANT_ADMIN']}
]
const pages={
  dashboard:['Overview','Monitor your workspace and current activity.'],
  organizations:['Organizations','Manage the registered tenants and their access.'],
  departments:['Departments','Organize employees by department.'],
  members:['Team members','Manage workspace employees and their access.'],
  projects:['Projects','Plan, prioritize and manage your projects.'],
  tasks:['Tasks','Track assignments and update work progress.'],
  audit:['Activity log','Review changes recorded in your organization.']
}
const singular={departments:'department',members:'employee',projects:'project',tasks:'task'}
function Metric({title,value,Icon,tone='teal'}){return <div className="metric"><div className={'metric-icon '+tone}><Icon size={21}/></div><span>{title}</span><strong>{value??'—'}</strong></div>}
function Dashboard({data,role,go}){
  if(!data)return null
  const c=data.counts
  const superAdmin=role==='SUPER_ADMIN'
  const employee=role==='EMPLOYEE'
  const stats=superAdmin?[['Organizations',c.organizations,Building2],['Active tenants',c.active,CheckCircle2],['Suspended tenants',c.suspended,ShieldCheck],['Total projects',c.projects,FolderKanban]]:employee?[['Assigned projects',c.projects,FolderKanban],['My tasks',c.tasks,ClipboardList],['Completed',c.completed,CheckCircle2],['Remaining',c.pending,CalendarDays]]:[['Team members',c.members,Users],['Projects',c.projects,FolderKanban],['Tasks',c.tasks,ClipboardList],['Completed tasks',c.completed,CheckCircle2]]
  const percent=c.tasks?Math.round(c.completed/c.tasks*100):0
  return <><div className="welcome"><div><span className="eyebrow">{superAdmin?'PLATFORM OVERVIEW':'WORKSPACE OVERVIEW'}</span><h2>{superAdmin?'Your platform at a glance':data.organization?.name || 'Your workspace'}</h2><p>{superAdmin?'Manage tenant access and monitor platform activity.':employee?'Your assigned work and progress in one place.':'Manage your organization with confidence.'}</p></div><div className="welcome-security"><ShieldCheck size={32}/><span>{superAdmin?'Platform role':'Tenant-scoped access'}</span></div></div><div className="metrics">{stats.map(([title,value,Icon],i)=><Metric key={title} title={title} value={value} Icon={Icon} tone={['teal','blue','amber','green'][i]}/>)}</div><div className="dashboard-grid">
    <section className="panel"><div className="panel-title"><h3>{superAdmin?'Tenant status':'Task progress'}</h3><span className="muted">Current records</span></div><div className="progress-section"><div className="ring" style={{'--progress':(superAdmin?(c.organizations?Math.round(c.active/c.organizations*100):0):percent)+'%'}}><div><strong>{superAdmin?(c.organizations?Math.round(c.active/c.organizations*100):0):percent}%</strong><small>{superAdmin?'Active':'Completed'}</small></div></div><div className="progress-rows">{(superAdmin?[['ACTIVE',c.active],['SUSPENDED',c.suspended]]:statuses.map(s=>[s,data.statuses?.[s]||0])).map(([s,n])=><div className="progress-row" key={s}><Badge value={s}/><strong>{n}</strong></div>)}</div></div></section>
    <section className="panel"><div className="panel-title"><h3>{superAdmin?'Recent organizations':'Recent projects'}</h3><button className="text-button" onClick={()=>go(superAdmin?'organizations':'projects')}>View all <ArrowRight size={15}/></button></div>{data.recent?.length?data.recent.map(r=><div className="recent-row" key={r.id}><span className="tiny-icon">{superAdmin?<Building2 size={17}/>:<FolderKanban size={17}/>}</span><div><strong>{r.name}</strong><small>{superAdmin?r.industry||'Organization':dateLabel(r.dueDate)}</small></div><Badge value={r.status}/></div>):<Empty message={superAdmin?'No organizations yet':'No projects yet'}/>}</section>
  </div>{!superAdmin&&!employee&&<section className="panel activity-panel"><div className="panel-title"><h3>Recent activity</h3><button className="text-button" onClick={()=>go('audit')}>View log <ArrowRight size={15}/></button></div>{data.activity?.length?data.activity.map(a=><ActivityRow key={a.id} item={a}/>):<Empty message="No activity recorded yet"/>}</section>}</>
}
function Empty({message}){return <div className="empty"><ListChecks size={27}/><strong>{message}</strong><span>Records appear here when available.</span></div>}
function ActivityRow({item}){return <div className="recent-row"><span className="tiny-icon"><Activity size={17}/></span><div><strong>{label(item.action)}</strong><small>{item.user?.name||'System'} · {item.entity}</small></div><span className="muted">{dateLabel(item.createdAt)}</span></div>}
function Actions({children}){return <div className="actions">{children}</div>}
function IconButton({title,onClick,children,danger=false}){return <button type="button" title={title} aria-label={title} className={'icon-button '+(danger?'danger':'')} onClick={onClick}>{children}</button>}
function DataTable({page,rows,role,onEdit,onDelete,onStatus}){
  const isAdmin=role==='TENANT_ADMIN'
  if(page==='audit')return rows.length?rows.map(r=><ActivityRow key={r.id} item={r}/>):<Empty message="No activity matches your search"/>
  if(!rows.length)return <Empty message="No records found"/>
  const headings={organizations:['Organization','Industry','Members','Projects','Status','Actions'],departments:['Department','Description','Members','Actions'],members:['Name','Department','Designation','Role','Status','Actions'],projects:['Project','Priority','Due date','Tasks','Status',...(isAdmin?['Actions']:[])]}
  return <div className="table-scroll"><table><thead><tr>{headings[page].map(h=><th key={h}>{h}</th>)}</tr></thead><tbody>{rows.map(r=><tr key={r.id}>
    {page==='organizations'?<><td><strong>{r.name}</strong><small>{r.slug}</small></td><td>{r.industry||'—'}</td><td>{r._count?.memberships??0}</td><td>{r._count?.projects??0}</td><td><Badge value={r.status}/></td><td><button className="secondary small" onClick={()=>onStatus(r,r.status==='ACTIVE'?'SUSPENDED':'ACTIVE')}>{r.status==='ACTIVE'?'Suspend':'Activate'}</button></td></>:
    page==='departments'?<><td><strong>{r.name}</strong></td><td>{r.description||'—'}</td><td>{r._count?.members??0}</td><td><Actions><IconButton title="Edit department" onClick={()=>onEdit(r)}><Pencil size={16}/></IconButton><IconButton title="Delete department" onClick={()=>onDelete(r)} danger><Trash2 size={16}/></IconButton></Actions></td></>:
    page==='members'?<><td><div className="person-cell"><span className="avatar">{initials(r.user?.name)}</span><div><strong>{r.user?.name}</strong><small>{r.user?.email}</small></div></div></td><td>{r.department?.name||'—'}</td><td>{r.designation||'—'}</td><td>{roleLabel(r.role)}</td><td><Badge value={r.isActive&&r.user?.isActive?'ACTIVE':'INACTIVE'}/></td><td>{r.role==='EMPLOYEE'&&<Actions><IconButton title="Edit employee" onClick={()=>onEdit(r)}><Pencil size={16}/></IconButton></Actions>}</td></>:
    <><td><strong>{r.name}</strong><small>{r.description||'No description'}</small></td><td><Badge value={r.priority}/></td><td>{dateLabel(r.dueDate)}</td><td>{r._count?.tasks??0}</td><td><Badge value={r.status}/></td>{isAdmin&&<td><Actions><IconButton title="Edit project" onClick={()=>onEdit(r)}><Pencil size={16}/></IconButton><IconButton title="Delete project" onClick={()=>onDelete(r)} danger><Trash2 size={16}/></IconButton></Actions></td>}</>}
  </tr>)}</tbody></table></div>
}
function TaskBoard({rows,role,onEdit,onDelete,onStatus,busy}){
  return <div className="board">{statuses.map(status=><section className="board-column" key={status}><div className="board-head"><Badge value={status}/><span>{rows.filter(t=>t.status===status).length}</span></div>{rows.filter(t=>t.status===status).map(t=><article className="task-card" key={t.id}><div className="task-top"><small>{t.project?.name}</small><Badge value={t.priority}/></div><h3>{t.title}</h3>{t.description&&<p>{t.description}</p>}<div className="task-meta"><UserRound size={15}/>{t.assignee?.user?.name||'Unassigned'}</div><div className="task-meta"><CalendarDays size={15}/>{dateLabel(t.dueDate)}</div><div className="task-bottom"><select aria-label={'Status of '+t.title} disabled={busy} value={t.status} onChange={e=>onStatus(t,e.target.value)}>{statuses.map(s=><option key={s} value={s}>{label(s)}</option>)}</select>{role==='TENANT_ADMIN'&&<Actions><IconButton title="Edit task" onClick={()=>onEdit(t)}><Pencil size={15}/></IconButton><IconButton title="Delete task" onClick={()=>onDelete(t)} danger><Trash2 size={15}/></IconButton></Actions>}</div></article>)}{!rows.some(t=>t.status===status)&&<div className="board-empty">No tasks</div>}</section>)}</div>
}
function RecordDialog({page,record,options,onClose,onSave}){
  const [data,setData]=useState(()=>{
    if(page==='departments')return {name:record?.name||'',description:record?.description||''}
    if(page==='members')return record?{designation:record.designation||'',departmentId:record.departmentId||'',isActive:record.isActive}:{name:'',email:'',password:'',designation:'',departmentId:''}
    if(page==='projects')return {name:record?.name||'',description:record?.description||'',status:record?.status||'PLANNING',priority:record?.priority||'MEDIUM',startDate:dateInput(record?.startDate),dueDate:dateInput(record?.dueDate)}
    return {title:record?.title||'',description:record?.description||'',projectId:record?.projectId||options.projects[0]?.id||'',assigneeId:record?.assigneeId||'',status:record?.status||'TODO',priority:record?.priority||'MEDIUM',dueDate:dateInput(record?.dueDate)}
  })
  const [error,setError]=useState(''),[busy,setBusy]=useState(false)
  const set=(k,v)=>setData(d=>({...d,[k]:v}))
  const input=(key,caption,extra={})=><Field label={caption}><input {...extra} value={data[key]||''} onChange={e=>set(key,e.target.value)}/></Field>
  const select=(key,caption,choices)=><Field label={caption}><select value={data[key]??''} required={key==='projectId'} onChange={e=>set(key,e.target.value)}>{choices.map(c=><option key={c.value} value={c.value}>{c.label}</option>)}</select></Field>
  const enumOptions=values=>values.map(v=>({value:v,label:label(v)}))
  async function submit(e){e.preventDefault();setError('');setBusy(true);try{const body={...data};for(const k of ['departmentId','assigneeId','startDate','dueDate'])if(k in body)body[k]=body[k]||null;await onSave(body)}catch(err){setError(err.message)}finally{setBusy(false)}}
  return <div className="dialog-overlay"><section className="dialog" role="dialog" aria-modal="true" aria-label={(record?'Edit ':'Add ')+singular[page]}><div className="dialog-heading"><div><h2>{record?'Edit':'Add'} {singular[page]}</h2><p>Changes are saved to your workspace.</p></div><IconButton title="Close dialog" onClick={onClose}><X size={21}/></IconButton></div><form onSubmit={submit} className="form-grid">
    {page==='members'?<>{!record&&<>{input('name','Full name',{required:true,minLength:2})}{input('email','Email address',{required:true,type:'email'})}{input('password','Initial password',{required:true,type:'password',minLength:12,maxLength:72})}</>}{input('designation','Designation')}{select('departmentId','Department',[{value:'',label:'No department'},...options.departments.map(d=>({value:d.id,label:d.name}))])}{record&&<Field label="Membership access"><select value={String(data.isActive)} onChange={e=>set('isActive',e.target.value==='true')}><option value="true">Active</option><option value="false">Inactive</option></select></Field>}</>:<>
      {input(page==='tasks'?'title':'name',page==='tasks'?'Task title':'Name',{required:true,minLength:2,maxLength:120})}<Field label="Description"><textarea rows={3} value={data.description} onChange={e=>set('description',e.target.value)}/></Field>
      {page==='tasks'&&<>{select('projectId','Project',[{value:'',label:'Select project'},...options.projects.map(p=>({value:p.id,label:p.name}))])}{select('assigneeId','Assignee',[{value:'',label:'Unassigned'},...options.members.filter(m=>m.isActive&&m.user?.isActive).map(m=>({value:m.id,label:m.user?.name}))])}</>}
      {(page==='projects'||page==='tasks')&&<div className="form-two">{select('status','Status',enumOptions(page==='projects'?projectStatuses:statuses))}{select('priority','Priority',enumOptions(priorities))}</div>}
      {page==='projects'&&input('startDate','Start date',{type:'date'})}{(page==='projects'||page==='tasks')&&input('dueDate','Due date',{type:'date'})}
    </>}<ErrorMessage message={error}/><div className="dialog-actions"><button type="button" className="secondary" disabled={busy} onClick={onClose}>Cancel</button><button className="primary" disabled={busy}>{busy?'Saving…':record?'Save changes':'Create '+singular[page]}</button></div>
  </form></section></div>
}
function Workspace({session,onLogout}){
  const {token,user,organization}=session
  const [page,setPage]=useState('dashboard'),[data,setData]=useState(null),[loading,setLoading]=useState(true),[error,setError]=useState(''),[success,setSuccess]=useState(''),[query,setQuery]=useState(''),[filter,setFilter]=useState('ALL'),[mobile,setMobile]=useState(false),[dialog,setDialog]=useState(null),[options,setOptions]=useState({departments:[],members:[],projects:[]}),[busy,setBusy]=useState(false)
  const allowed=navItems.filter(n=>n.roles.includes(user.role))
  const isAdmin=user.role==='TENANT_ADMIN'
  const canCreate=isAdmin&&Object.keys(singular).includes(page)
  const load=useCallback(async(signal)=>{
    setLoading(true);setError('')
    try{const result=await request('/workspace/'+page,token);if(!signal?.aborted)setData(result)}
    catch(err){if(!signal?.aborted){setError(err.message);setData(null);if(err.status===401||(err.status===403&&page==='dashboard'))onLogout()}}
    finally{if(!signal?.aborted)setLoading(false)}
  },[page,token,onLogout])
  useEffect(()=>{const c=new AbortController();const schedule=setTimeout(()=>{void load(c.signal)},0);return ()=>{clearTimeout(schedule);c.abort()}},[load])
  function go(next){if(!allowed.some(n=>n.key===next))return;if(next===page){setMobile(false);return}setLoading(true);setPage(next);setData(null);setQuery('');setFilter('ALL');setSuccess('');setError('');setMobile(false)}
  async function open(record=null){setError('');setSuccess('');setBusy(true);try{const opts={departments:[],members:[],projects:[]};if(page==='members')opts.departments=await request('/workspace/departments',token);if(page==='tasks'){[opts.projects,opts.members]=await Promise.all([request('/workspace/projects',token),request('/workspace/members',token)])}setOptions(opts);setDialog({record})}catch(err){setError(err.message)}finally{setBusy(false)}}
  async function save(payload){const record=dialog.record;await request('/workspace/'+page+(record?'/'+record.id:''),token,record?'PATCH':'POST',payload);setDialog(null);setSuccess(record?'Changes saved.':'Record created.');await load()}
  async function mutate(r,method,payload,confirmText){if(confirmText&&!window.confirm(confirmText))return;setError('');setSuccess('');setBusy(true);try{await request('/workspace/'+page+'/'+r.id,token,method,payload);setSuccess(method==='DELETE'?'Record deleted.':'Changes saved.');await load()}catch(err){setError(err.message)}finally{setBusy(false)}}
  const rows=Array.isArray(data)?data.filter(r=>{
    const match=[r.name,r.title,r.description,r.industry,r.designation,r.slug,r.user?.name,r.user?.email,r.department?.name,r.project?.name,r.assignee?.user?.name,r.action,r.entity].filter(Boolean).join(' ').toLowerCase().includes(query.toLowerCase())
    return match&&(filter==='ALL'||r.status===filter||r.priority===filter)
  }):[]
  const filterOptions=page==='projects'?projectStatuses:page==='tasks'?priorities:page==='organizations'?['ACTIVE','SUSPENDED']:[]
  return <div className="app-shell"><aside className={'sidebar '+(mobile?'mobile-open':'')}><Brand/><div className="workspace-name"><div className="workspace-icon">{user.role==='SUPER_ADMIN'?<ShieldCheck size={20}/>:<Building2 size={20}/>}</div><div><strong>{organization?.name||'Platform administration'}</strong><small>{roleLabel(user.role)}</small></div></div><div className="nav-label">WORKSPACE</div><nav>{allowed.map(({key,text,Icon})=><button key={key} onClick={()=>go(key)} className={page===key?'active':''}><Icon size={20}/><span>{text}</span></button>)}</nav><div className="sidebar-bottom"><div className="secure-label"><ShieldCheck size={18}/><div><strong>Access protected</strong><small>Authenticated workspace</small></div></div><button className="logout" onClick={onLogout}><LogOut size={18}/> Sign out</button></div></aside>{mobile&&<button className="mobile-overlay" aria-label="Close navigation" onClick={()=>setMobile(false)}/>}<main className="main"><header className="topbar"><div className="breadcrumbs"><IconButton title="Toggle navigation" onClick={()=>setMobile(v=>!v)}><Menu size={23}/></IconButton><span>Workspace</span><span>/</span><strong>{pages[page][0]}</strong></div><div className="top-user"><span className="avatar">{initials(user.name)}</span><div><strong>{user.name}</strong><small>{roleLabel(user.role)}</small></div></div></header><div className="content"><div className="page-heading"><div><h1>{pages[page][0]}</h1><p>{pages[page][1]}</p></div><div className="heading-actions"><button className="secondary" disabled={loading||busy} onClick={()=>load()}><RefreshCw size={17}/> Refresh</button>{canCreate&&<button className="primary" disabled={loading||busy} onClick={()=>open()}><Plus size={18}/> Add {singular[page]}</button>}</div></div><ErrorMessage message={error}/>{success&&<div className="notice success" role="status"><CheckCircle2 size={18}/>{success}</div>}{loading?<div className="loading"><span className="spinner"/> Loading workspace…</div>:data!==null?(page==='dashboard'?<Dashboard data={data} role={user.role} go={go}/>:<><div className="toolbar"><div className="search-field"><Search size={18}/><input aria-label="Search records" placeholder={'Search '+pages[page][0].toLowerCase()+'…'} value={query} onChange={e=>setQuery(e.target.value)}/>{query&&<IconButton title="Clear search" onClick={()=>setQuery('')}><X size={15}/></IconButton>}</div>{filterOptions.length>0&&<select aria-label="Filter records" value={filter} onChange={e=>setFilter(e.target.value)}><option value="ALL">All {page==='tasks'?'priorities':'statuses'}</option>{filterOptions.map(s=><option key={s} value={s}>{label(s)}</option>)}</select>}<span className="record-count">{rows.length} record{rows.length===1?'':'s'}</span></div>{page==='tasks'?<TaskBoard rows={rows} role={user.role} onEdit={open} onDelete={r=>mutate(r,'DELETE',undefined,'Delete this task?')} onStatus={(r,s)=>mutate(r,'PATCH',{status:s})} busy={busy}/>:<section className="panel table-panel"><DataTable page={page} rows={rows} role={user.role} onEdit={open} onDelete={r=>mutate(r,'DELETE',undefined,'Delete this '+singular[page]+'?')} onStatus={(r,s)=>mutate(r,'PATCH',{status:s},label(s)+' '+r.name+'?')}/></section>}</>):<div className="panel"><Empty message="Unable to load data"/><button className="secondary" onClick={()=>load()}>Retry</button></div>}</div></main>{dialog&&<RecordDialog page={page} record={dialog.record} options={options} onClose={()=>setDialog(null)} onSave={save}/>}</div>
}
export default function App(){
  const [session,setSession]=useState(readSession)
  const onLogin=useCallback(s=>{sessionStorage.setItem(sessionKey,JSON.stringify(s));setSession(s)},[])
  const onLogout=useCallback(()=>{sessionStorage.removeItem(sessionKey);setSession(null)},[])
  return session?<Workspace key={session.token} session={session} onLogout={onLogout}/>:<Auth onLogin={onLogin}/>
}
