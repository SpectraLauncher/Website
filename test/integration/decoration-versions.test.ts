import { createRequire } from 'node:module'
import { createServer } from 'node:http'
import { readFileSync } from 'node:fs'
import sharp from 'sharp'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { cosmeticsPostgres } from '../helpers/cosmetics-postgres'
import { validateDecorationBundle } from '../../server/utils/decoration-bundle'
import * as versions from '../../server/utils/decoration-versions'
import { decorationBody } from '../../server/utils/decoration-body'
import { isAdmin } from '../../shared/utils/staff-roles'

const database = vi.hoisted(() => ({ pool: null as import('pg').Pool | null }))
vi.mock('../../server/utils/db', () => ({
  one: async (sql: string, params: unknown[]) => (await database.pool!.query(sql,params)).rows[0],
  q: async (sql: string, params: unknown[]) => (await database.pool!.query(sql,params)).rows,
  usePool: () => database.pool!,
}))
const root = 'server/assets/cosmetics/wisp/'
const files = Object.fromEntries(['geometry.json','animations.json','channels.json','texture.png','emissive.png'].map(name => [name, name.endsWith('.png') ? readFileSync(root+name).toString('base64') : JSON.parse(readFileSync(root+name,'utf8'))]))

describe.runIf(process.env.SPECTRA_POSTGRES_TESTS === 'true')('decoration replacement versions over HTTP', () => {
  const server = createServer()
  let postgres: Awaited<ReturnType<typeof cosmeticsPostgres>>, base: string, originalHash: string, texture: string
  beforeAll(async () => {
    postgres = await cosmeticsPostgres(); database.pool = postgres.pool
    await postgres.pool.query(`ALTER TABLE project ADD COLUMN owner_id TEXT, ADD COLUMN slug TEXT, ADD COLUMN meta JSONB NOT NULL DEFAULT '{}', ADD COLUMN updated BIGINT DEFAULT 0;
      ALTER TABLE version ADD COLUMN number TEXT, ADD COLUMN name TEXT, ADD COLUMN changelog TEXT DEFAULT '', ADD COLUMN channel TEXT, ADD COLUMN meta JSONB;
      CREATE UNIQUE INDEX version_number ON version (project_id,number);
      ALTER TABLE version_file ADD COLUMN filename TEXT, ADD COLUMN size INTEGER, ADD COLUMN sha1 TEXT, ADD COLUMN object_key TEXT, ADD COLUMN created BIGINT;
      ALTER TABLE cosmetic_blob ADD COLUMN created BIGINT;
      CREATE TABLE cosmetic_creator (user_id TEXT PRIMARY KEY);
      INSERT INTO "user"(id,role) VALUES ('creator',NULL),('other',NULL),('fan',NULL);
      INSERT INTO cosmetic_creator VALUES ('creator'),('other');`)
    const picture = await sharp(Buffer.from(files['texture.png'] as string,'base64')).ensureAlpha().raw().toBuffer({resolveWithObject:true})
    for(let at=0;at<picture.data.length;at+=4) if(picture.data[at+3] && picture.data[at]!>150) { picture.data[at]=picture.data[at+1]=picture.data[at+2]=128; break }
    texture = (await sharp(picture.data,{raw:{width:64,height:64,channels:4}}).png().toBuffer()).toString('base64')
    const require = createRequire(import.meta.url), h3 = createRequire(require.resolve('nuxt/package.json'))('h3')
    for(const name of ['createError','defineEventHandler','getHeader','getRouterParam','setHeader','setResponseStatus']) vi.stubGlobal(name,h3[name])
    for(const [name,value] of Object.entries(versions)) vi.stubGlobal(name,value)
    vi.stubGlobal('decorationBody',decorationBody); vi.stubGlobal('isAdmin',isAdmin)
    vi.stubGlobal('recordStaffAction',vi.fn()); vi.stubGlobal('forgetGameCatalog',vi.fn()); vi.stubGlobal('rateLimit',vi.fn())
    vi.stubGlobal('requireDecorationCreator',async(event:any)=>{
      const actor=(await postgres.pool.query('SELECT id,role FROM "user" WHERE id=$1',[h3.getHeader(event,'x-user')??''])).rows[0]
      if(!actor || !isAdmin(actor) && !(await postgres.pool.query('SELECT user_id FROM cosmetic_creator WHERE user_id=$1',[actor.id])).rowCount) throw h3.createError({statusCode:404})
      return actor
    })
    const router = h3.createRouter().get('/versions/:id',(await import('../../server/api/catalog/decorations/[id]/versions.get')).default).post('/versions/:id',(await import('../../server/api/catalog/decorations/[id]/versions.post')).default)
    server.on('request',h3.toNodeListener(h3.createApp().use(router)))
    await new Promise<void>(resolve=>server.listen(0,'127.0.0.1',resolve))
    base=`http://127.0.0.1:${(server.address() as any).port}`
  })
  beforeEach(async()=>{
    await postgres.pool.query('DELETE FROM version_file; DELETE FROM version; DELETE FROM cosmetic_blob; DELETE FROM project; DELETE FROM cosmetic_wardrobe')
    const parsed=await validateDecorationBundle({format:1,slot:'companion',files,allowOutline:false})
    originalHash=parsed.sha512
    await postgres.pool.query('INSERT INTO project (id,owner_id,slug,type,status,meta) VALUES (\'p\',\'creator\',\'test-wisp\',\'cosmetic\',\'published\',$1)',[{slot:'companion',priceMinor:599,tags:['featured'],channels:files['channels.json']}])
    await postgres.pool.query('INSERT INTO cosmetic_blob (sha512,content) VALUES ($1,$2)',[parsed.sha512,parsed.content])
    await postgres.pool.query('INSERT INTO version (id,project_id,created,number) VALUES (\'old-version\',\'p\',1,\'1.0.0\')')
    await postgres.pool.query('INSERT INTO version_file (id,version_id,sha512) VALUES (\'old-file\',\'old-version\',$1)',[parsed.sha512])
    await postgres.pool.query('INSERT INTO cosmetic_wardrobe (user_id,wear,settings) VALUES (\'fan\',$1,$2)',[['p'],{p:{colors:{color_0:'#ff8800'}}}])
  })
  afterAll(async()=>{ await new Promise<void>(resolve=>server.close(()=>resolve())); await postgres?.close(); vi.unstubAllGlobals() })
  const input=(extra:Record<string,unknown>={})=>({action:'publish',baseSha512:originalHash,number:'1.0.1',changelog:'Fixed the texture.',authorship:true,files:{'texture.png':texture},...extra})
  const request=(actor:string,body?:unknown)=>fetch(base+'/versions/p',{method:body?'POST':'GET',headers:{'x-user':actor,...(body?{'content-type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{})})
  const count=async()=>Number((await postgres.pool.query('SELECT COUNT(*) AS n FROM version')).rows[0].n)

  it.each(['','fan','other'])('rejects reads and writes by %s without revealing the files',async actor=>{
    expect((await request(actor)).status).toBe(404)
    expect((await request(actor,input({action:'preview'}))).status).toBe(404)
    expect((await request(actor,input())).status).toBe(404)
    expect(await count()).toBe(1)
  })
  it('lets the creator download current files and inspect version history',async()=>{
    const response=await request('creator'),data=await response.json()
    expect(response.status).toBe(200);expect(data).toMatchObject({sha512:originalHash,number:'1.0.0',nextNumber:'1.0.1',bundle:{files}})
    expect(response.headers.get('cache-control')).toBe('private, no-store')
  })
  it('validates a partial replacement without saving or changing the published bundle',async()=>{
    const response=await request('creator',input({action:'preview'})),data=await response.json()
    expect(response.status).toBe(200);expect(data.sha512).not.toBe(originalHash)
    expect(data.bundle.files).toEqual({...files,'texture.png':texture})
    expect(await count()).toBe(1)
    expect((await postgres.pool.query('SELECT COUNT(*)::int AS n FROM cosmetic_blob')).rows[0].n).toBe(1)
  })
  it('publishes the previewed files in place and preserves wardrobes, prices and previous downloads',async()=>{
    const candidate=await(await request('creator',input({action:'preview'}))).json()
    const response=await request('creator',input()),result=await response.json()
    expect(response.status).toBe(201);expect(result).toMatchObject({id:'p',sha512:candidate.sha512,number:'1.0.1',status:'published'})
    expect(await count()).toBe(2)
    expect((await postgres.pool.query('SELECT owner_id,slug,status,meta FROM project')).rows[0]).toMatchObject({owner_id:'creator',slug:'test-wisp',status:'published',meta:{priceMinor:599,tags:['featured']}})
    expect((await postgres.pool.query('SELECT wear,settings FROM cosmetic_wardrobe')).rows[0]).toEqual({wear:['p'],settings:{p:{colors:{color_0:'#ff8800'}}}})
    expect((await postgres.pool.query('SELECT content FROM cosmetic_blob WHERE sha512=$1',[originalHash])).rowCount).toBe(1)
    expect((await postgres.pool.query('SELECT changelog FROM version WHERE number=\'1.0.1\'')).rows[0].changelog).toBe('Fixed the texture.')
  })
  it('rejects stale concurrent uploads rather than silently replacing another repair',async()=>{
    const results=await Promise.all([request('creator',input()),request('creator',input({number:'1.0.2'}))])
    expect(results.map(response=>response.status).sort()).toEqual([201,409]);expect(await count()).toBe(2)
    expect((await request('creator',input({number:'1.0.3'}))).status).toBe(409)
  })
  it('accepts a complete bundle and allows optional animation and emissive files to be removed',async()=>{
    const replacement={format:1,slot:'companion',files:{'geometry.json':files['geometry.json'],'texture.png':texture,'channels.json':files['channels.json']},allowOutline:false}
    const response=await request('creator',input({files:undefined,bundle:replacement})),result=await response.json()
    expect(response.status).toBe(201)
    const saved=JSON.parse((await postgres.pool.query('SELECT content FROM cosmetic_blob WHERE sha512=$1',[result.sha512])).rows[0].content.toString())
    expect(saved.files).toEqual(replacement.files)
    expect((await postgres.pool.query('SELECT meta FROM project')).rows[0].meta.assetFiles.sort()).toEqual(Object.keys(replacement.files).sort())
  })
  it.each([{authorship:false},{number:'../file'},{number:'1.0.0'},{files:{'texture.png':'bad'}},{files:{},removeFiles:['geometry.json']},{files:{}},{files:undefined,bundle:{format:1,slot:'head',files}}])('keeps the previous version when the replacement is invalid: %j',async extra=>{
    expect([400,409]).toContain((await request('creator',input(extra))).status)
    expect(await count()).toBe(1)
  })
  it('allows only administrators to repair built-ins and protects that repair from automatic asset updates',async()=>{
    await postgres.pool.query("UPDATE project SET meta=meta || '{\"builtinId\":\"wisp\"}'::jsonb")
    expect((await request('creator',input())).status).toBe(404)
    expect((await request('game-test-admin',input())).status).toBe(201)
    expect((await postgres.pool.query('SELECT meta FROM project')).rows[0].meta).toMatchObject({builtinAssetsCustom:true,builtinAssetRevision:'1',priceMinor:599})
  })
  it('keeps replacement versions private when the project is a draft',async()=>{
    await postgres.pool.query("UPDATE project SET status='draft'")
    expect((await(await request('creator',input())).json()).status).toBe('draft')
    expect((await postgres.pool.query('SELECT status FROM project')).rows[0].status).toBe('draft')
  })
})
