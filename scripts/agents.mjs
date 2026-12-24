// Один источник для Claude Code и Codex: .agents/. Здесь только мост к форматам, которые различаются.
// node scripts/agents.mjs — синхронизировать, --check — только проверить.
import fs from 'node:fs'
import path from 'node:path'
import {fileURLToPath} from 'node:url'
import {parse} from 'yaml'
process.chdir(fileURLToPath(new URL('..',import.meta.url)))
const check=process.argv.includes('--check')
const errors=[],notes=[],changes=[]
const MARK='# Создано scripts/agents.mjs из '
const BEGIN='# BEGIN .agents/mcp.json (npm run agents)',END='# END .agents/mcp.json'
const read=f=>fs.existsSync(f)?fs.readFileSync(f,'utf8'):null
const list=d=>fs.existsSync(d)?fs.readdirSync(d,{withFileTypes:true}).filter(e=>!e.name.startsWith('.')):[]
const readJson=f=>{try{return JSON.parse(read(f)??'{}')}catch(e){errors.push(f+': '+e.message);return {}}}
const put=(file,text)=>{
 if(read(file)===text)return
 changes.push([file,()=>{fs.mkdirSync(path.dirname(file),{recursive:true});fs.writeFileSync(file,text)}])
}
const link=(file,source)=>{
 const target=path.relative(path.dirname(file),source)
 const stat=fs.lstatSync(file,{throwIfNoEntry:false})
 if(stat&&!stat.isSymbolicLink())return errors.push(`${file}: ожидалась ссылка на ${source}. Перенесите содержимое в ${source} и удалите ${file}`)
 const wanted=fs.existsSync(source)
 if(wanted?stat&&fs.readlinkSync(file)===target:!stat)return
 changes.push([file,()=>{
  if(stat)fs.unlinkSync(file)
  if(wanted){fs.mkdirSync(path.dirname(file),{recursive:true});fs.symlinkSync(target,file)}
 }])
}
const document=file=>{
 const m=read(file).match(/^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)([\s\S]*)$/)
 let meta=null
 try{meta=m&&parse(m[1])}catch(e){errors.push(file+': '+e.message.split('\n')[0]);return null}
 if(!meta||typeof meta!=='object'){errors.push(file+': нет YAML frontmatter');return null}
 for(const key of ['name','description'])if(typeof meta[key]!=='string'||!meta[key].trim()){errors.push(`${file}: нужно поле ${key}`);return null}
 if(!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(meta.name)||meta.name.length>64)errors.push(`${file}: name — строчная латиница, цифры и дефисы, до 64 знаков`)
 if(meta.description.length>1024)errors.push(file+': description длиннее 1024 знаков')
 if(!m[2].trim())errors.push(file+': нет инструкций после frontmatter')
 return {meta,body:m[2].trim()}
}

// Неизвестное расширение должно быть замечено, а не молча пропущено.
const known=['skills','agents','hooks','hooks.json','mcp.json']
for(const e of list('.agents'))if(!known.includes(e.name))errors.push(`.agents/${e.name}: мост не знает этот тип расширения. Добавьте его в scripts/agents.mjs`)
if(!/^@AGENTS\.md\s*$/m.test(read('CLAUDE.md')??''))errors.push('CLAUDE.md: нет строки импорта @AGENTS.md')
if(Buffer.byteLength(read('AGENTS.md')??'')>32768)errors.push('AGENTS.md больше 32 KiB: Codex прочитает его не полностью')

// Навыки: общий формат. Codex читает .agents/skills сам, Claude — через ссылку.
link('.claude/skills','.agents/skills')
let skills=0
for(const e of list('.agents/skills')){
 const file=`.agents/skills/${e.name}/SKILL.md`
 if(!fs.existsSync(file)){errors.push(`.agents/skills/${e.name}: навык — это папка с SKILL.md`);continue}
 const doc=document(file)
 if(doc&&doc.meta.name!==e.name)errors.push(`${file}: name должен совпадать с папкой`)
 skills++
}

// Агенты: Markdown для Claude — источник, TOML для Codex создаётся.
link('.claude/agents','.agents/agents')
const agents=new Map()
for(const e of fs.existsSync('.agents/agents')?fs.readdirSync('.agents/agents',{recursive:true,withFileTypes:true}):[]){
 if(e.isDirectory()||e.name.startsWith('.'))continue
 const file=path.join(e.parentPath,e.name)
 if(!e.name.endsWith('.md')){errors.push(file+': агент — это файл .md');continue}
 const doc=document(file)
 if(!doc)continue
 const {name,description,...rest}=doc.meta
 if(agents.has(name)){errors.push(`${file}: имя ${name} уже занято`);continue}
 if(Object.keys(rest).length)notes.push(`${file}: поля ${Object.keys(rest).join(', ')} действуют только в Claude. Важные ограничения повторите в тексте агента`)
 const text=`${MARK}${file}. Правьте источник.\n`+Object.entries({name,description:description.trim(),developer_instructions:doc.body}).map(([k,v])=>k+' = '+JSON.stringify(v)+'\n').join('')
 agents.set(name,text)
 put(`.codex/agents/${name}.toml`,text)
}
for(const e of list('.codex/agents')){
 const file='.codex/agents/'+e.name
 if(agents.has(e.name.replace(/\.toml$/,'')))continue
 if(read(file).startsWith(MARK))changes.push([file,()=>fs.unlinkSync(file)])
 else errors.push(`${file}: нет источника в .agents/agents`)
}

// MCP: .agents/mcp.json в формате Claude, для Codex — блок в .codex/config.toml.
link('.mcp.json','.agents/mcp.json')
const toml=v=>Array.isArray(v)?'['+v.map(toml).join(', ')+']':v&&typeof v==='object'?'{ '+Object.entries(v).map(([k,x])=>JSON.stringify(k)+' = '+toml(x)).join(', ')+' }':JSON.stringify(v)
const servers=Object.entries(readJson('.agents/mcp.json').mcpServers??{})
let block=''
for(const [name,{type,command,args,env,url,headers,...rest}] of servers){
 const where=`.agents/mcp.json, ${name}: `, out={}
 if(Object.keys(rest).length)errors.push(where+'мост не переносит поля '+Object.keys(rest).join(', '))
 if(url?type!=='http':!command||(type??'stdio')!=='stdio')errors.push(where+'нужен command или url с "type": "http"')
 if(url)out.url=url
 else Object.assign(out,{command},args&&{args})
 for(const [key,value] of Object.entries(env??{})){
  if(value==='${'+key+'}')(out.env_vars??=[]).push(key)
  else (out.env??={})[key]=value
 }
 for(const [key,value] of Object.entries(headers??{})){
  const [,bearer,variable]=value.match(/^(Bearer )?\$\{(\w+)\}$/)??[]
  if(bearer&&key.toLowerCase()==='authorization')out.bearer_token_env_var=variable
  else if(variable&&!bearer)(out.env_http_headers??={})[key]=variable
  else (out.http_headers??={})[key]=value
 }
 if(JSON.stringify(out).includes('${'))errors.push(where+'Codex подставляет переменные только как "KEY": "${KEY}" в env, "${VAR}" или "Bearer ${VAR}" в headers')
 block+=`\n[mcp_servers.${JSON.stringify(name)}]\n`+Object.entries(out).map(([k,v])=>k+' = '+toml(v)+'\n').join('')
}
const config=read('.codex/config.toml')??''
const start=config.indexOf(BEGIN),stop=config.indexOf(END)
if((start<0)!==(stop<0)||stop<start)errors.push('.codex/config.toml: повреждены границы блока MCP')
else{
 const before=(start<0?config:config.slice(0,start)).trimEnd(),after=start<0?'':config.slice(stop+END.length).trim()
 put('.codex/config.toml',[before,block&&BEGIN+block+END,after].filter(Boolean).join('\n\n')+'\n')
}

// Хуки: общий формат JSON. Codex читает его по ссылке, Claude — из ключа hooks в settings.json.
link('.codex/hooks.json','.agents/hooks.json')
const hooks=readJson('.agents/hooks.json').hooks??{}
const events=['SessionStart','SessionEnd','UserPromptSubmit','PreToolUse','PermissionRequest','PostToolUse','PreCompact','PostCompact','SubagentStart','SubagentStop','Stop','Interrupt']
for(const [event,groups] of Object.entries(hooks)){
 if(!events.includes(event))errors.push(`.agents/hooks.json: события ${event} нет в обоих инструментах`)
 for(const hook of groups.flatMap(g=>g.hooks??[])){
  if(hook.type!=='command')errors.push(`.agents/hooks.json, ${event}: общий тип хука — только command`)
  else if(/CLAUDE_|\.claude\/|\.codex\//.test(hook.command))errors.push(`.agents/hooks.json, ${event}: путь к скрипту задайте как "$(git rev-parse --show-toplevel)/.agents/hooks/…"`)
 }
}
const settings=readJson('.claude/settings.json')
if(JSON.stringify(settings.hooks??{})!==JSON.stringify(hooks)){
 if(Object.keys(hooks).length)settings.hooks=hooks
 else delete settings.hooks
 put('.claude/settings.json',JSON.stringify(settings,null,2)+'\n')
}

for(const n of notes)console.log('Внимание · '+n)
if(errors.length||(check&&changes.length)){
 for(const e of errors)console.error('Ошибка · '+e)
 if(check)for(const [file] of changes)console.error('Не синхронизировано · '+file+' · выполните npm run agents')
 process.exit(1)
}
for(const [file,apply] of changes){apply();console.log('Обновлено · '+file)}
console.log(`OK · навыков ${skills} · агентов ${agents.size} · MCP ${servers.length} · событий с хуками ${Object.keys(hooks).length}`)
