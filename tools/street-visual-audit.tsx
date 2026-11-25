/** Inert visual fixtures rendered from real components. Never imported by the app. */
import React, { type ReactNode } from 'react'
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import App from '../src/App'
import LessonPlayer from '../src/lesson-player/LessonPlayer'
import UnitAssessment from '../src/assessment/UnitAssessment'
import FinalAssessment from '../src/assessment/FinalAssessment'
import CompletionPage from '../src/completion/CompletionPage'
import QaCompletion from '../src/dev/QaCompletion'
import AuthEntry from '../src/auth/AuthEntry'
import { createEntryFlow } from '../src/auth/auth-entry-state'
import { createLearningCache, LearningCacheContext } from '../src/auth/LearningCacheProvider'
import manifest from '../src/lesson-manifest.json'
import type { AuthContextValue } from '../src/auth/AuthProvider'

const mocks = vi.hoisted(() => ({ auth: vi.fn(), profile: vi.fn(), status: vi.fn() }))
vi.mock('../src/auth/AuthProvider', () => ({ useAuth: mocks.auth }))
vi.mock('../src/auth/LearnerProfileProvider', async original => ({ ...await original<typeof import('../src/auth/LearnerProfileProvider')>(), useLearnerProfile: mocks.profile }))
vi.mock('../src/certification/certification-api', () => {
  const fixture = { status: mocks.status, recordRemediationVisit: async () => ({ recorded: true }), recordLessonCompletion: async () => ({ completedAt: '2026-11-23T00:00:00Z' }) }
  return { certificationApi: fixture, bindCertificationApi: () => fixture }
})
vi.mock('../src/lib/supabase', () => ({ supabase: { auth: {}, functions: { invoke: async () => ({data: {}, error: null}) } } }))

it('renders isolated audit fixtures from real screens without contacting any service', async () => {
  const network = vi.fn(() => { throw new Error('Network forbidden in visual fixtures') })
  vi.stubGlobal('fetch', network)
  let playerReady: (() => void) | undefined
  window.YT = { Player: class { constructor(_element: unknown, options: {events: {onReady: () => void}}) {playerReady=options.events.onReady} destroy(){} pauseVideo(){} playVideo(){} seekTo(){} getCurrentTime(){return 0} } as never, PlayerState: { PLAYING: 1, PAUSED: 2, ENDED: 0 } }
  const cache = createLearningCache('street-visual-audit')
  const user = { id: 'street-visual-audit', email: 'deniz@example.invalid', user_metadata: {} }
  const auth = { user, session: { user, access_token: 'fixture-only-not-a-token' }, isLoading: false, error: null, initializationStatus: 'ready', callbackStatus: 'none', recoveryStatus: 'idle', signOut: async () => true, restartAuthentication: () => undefined, entryFlow: createEntryFlow() } as unknown as AuthContextValue
  const profile = { status: 'ready', profile: { first_name: 'Deniz', last_name: 'Yılmaz', education_work_status: 'university_student', status_other: null, marketing_consent: false }, enrollment: {}, error: null, isSubmitting: false, retry: () => undefined, signOut: async () => undefined, submit: async () => false }
  mocks.auth.mockImplementation(() => auth); mocks.profile.mockImplementation(() => profile)
  mocks.status.mockResolvedValue({ eligibility: { eligible: false }, certificate: null })
  const views: {id:string;label:string;html:string}[]=[]
  let shell: HTMLElement | null = null
  const mount = async (node:ReactNode) => { cleanup(); await act(async () => { render(<LearningCacheContext.Provider value={cache}>{node}</LearningCacheContext.Provider>) }) }
  const reset = (complete=false) => {
    cleanup(); localStorage.clear(); cache.activate(); cache.write('orientation','complete'); cache.write('unit-introductions',JSON.stringify([1,2,3,4,5,6]));
    if(complete) for(const unit of manifest.units){for(const lesson of unit.lessons)cache.progress.writeCompletion(lesson.id);cache.progress.forceAssessmentResult(unit.unit,6)}
  }
  const capture = (id:string,label:string,inShell=false) => {
    let clone=document.querySelector('#root')?.cloneNode(true) as HTMLElement | undefined
    // Testing Library's container owns the App's top-level element.
    const container=document.body.querySelector('div:not([class]):not([id])')
    clone=container?.firstElementChild?.cloneNode(true) as HTMLElement
    if(!clone)throw new Error('Missing rendered screen '+id)
    if(inShell&&shell){const layout=shell.cloneNode(true) as HTMLElement;const workspace=layout.querySelector('.workspace-inner')!;workspace.replaceChildren(clone);clone=layout}
    clone.querySelectorAll('.dev-tools').forEach(n=>n.remove())
    clone.querySelectorAll('form').forEach(form=>{const replacement=document.createElement('div');replacement.className=form.className;replacement.innerHTML=form.innerHTML;form.replaceWith(replacement)})
    clone.querySelectorAll('a').forEach(a=>a.removeAttribute('href'))
    clone.querySelectorAll('input[type="password"]').forEach(i=>i.removeAttribute('value'))
    views.push({id,label,html:clone.outerHTML})
  }
  const app = async (id:string,label:string,path:string) => {window.history.replaceState(null,'','/#'+path);await mount(<App/>);capture(id,label)}
  reset();auth.user=null;auth.session=null
  await app('landing','Campaign landing','/')
  await app('login','Sign in','/register')
  await app('signup','Sign up','/signup')
  await mount(<AuthEntry initialMode="forgot"/>);capture('forgot','Password recovery')
  await app('help','Help & support','/help');await app('credits','Credits','/credits')
  auth.user=user as AuthContextValue['user'];auth.session={user,access_token:'fixture-only-not-a-token'} as AuthContextValue['session']
  profile.status='incomplete';await app('profile','Profile completion','/register');profile.status='ready'
  reset();cache.remove('orientation');await app('orientation','Program orientation','/introduction')
  reset();await app('landing-signed-in','Campaign landing · enrolled learner','/');await app('course-new','Course home · first visit','/course')
  cache.progress.writeCompletion('1.1');cache.progress.writeCompletion('1.2');await app('course-progress','Course home · in progress','/course')
  for(const unit of manifest.units){reset(true);cache.write('unit-introductions','[]');await app('unit-intro-'+unit.unit,'Unit '+unit.unit+' · introduction','/unit/'+unit.unit);reset(true);await app('unit-list-'+unit.unit,'Unit '+unit.unit+' · lessons','/unit/'+unit.unit)}
  for (const id of ['1.2','4.1']) { reset(true);const state=cache.progress.readLearnerState();delete state.lessons[id];delete state.lessonBriefings[id];cache.write('progress',JSON.stringify(state));await app('lesson-brief-'+id,'Before lesson · '+id,'/lesson/'+id) }
  reset(true);{const state=cache.progress.readLearnerState();delete state.lessons['6.4'];delete state.lessonBriefings['6.4'];cache.write('progress',JSON.stringify(state))}await app('lesson-brief','Before lesson · long copy','/lesson/6.4')
  fireEvent.click(screen.getByRole('button',{name:'Videoya geç →'}));await act(async()=>{await new Promise(resolve=>setTimeout(resolve,260))});capture('lesson-video','Lesson player · runtime video mount')
  reset(true);await app('unit-assessment','Unit assessment · briefing','/assessment/1');fireEvent.click(screen.getByRole('button',{name:/Öğrenme rotam/}));capture('mobile-navigation','Compact curriculum · expanded');fireEvent.click(screen.getByRole('button',{name:/Öğrenme rotam/}));shell=document.querySelector('.academy-app')!.cloneNode(true) as HTMLElement
  reset();cache.progress.writeCompletion('1.1');await mount(<LessonPlayer lessonId="1.1" onNext={()=>{}}/>);await act(async()=>{playerReady?.()});capture('lesson-complete','Lesson completed · poster',true);reset(true)
  cache.progress.resetUnitAssessment(1)
  await mount(<UnitAssessment unit={1} unitName="Readiness" onExit={()=>{}} onPassed={()=>{}} onProgress={()=>{}}/>);
  fireEvent.click(screen.getByRole('button',{name:'Değerlendirmeye başla →'}));await act(async()=>{});capture('unit-question','Unit assessment · question',true)
  const first=document.querySelector<HTMLInputElement>('.option-list input')!;fireEvent.click(first)
  const inputs=document.querySelectorAll<HTMLInputElement>('.option-list input')
  if(first.type==='checkbox')for(const input of inputs){if(!input.checked)fireEvent.click(input)}
  fireEvent.click(screen.getByRole('button',{name:'Cevabı kontrol et'}));await act(async()=>{});capture('unit-feedback','Unit assessment · checked response',true)
  for(const score of [7,5]){cache.progress.forceAssessmentResult(1,score);await mount(<UnitAssessment unit={1} unitName="Readiness" onExit={()=>{}} onPassed={()=>{}} onProgress={()=>{}}/>);capture('unit-result-'+score,score===7?'Unit passed':'Review & retry',true)}
  reset(true);await mount(<FinalAssessment onExit={()=>{}} onPassed={()=>{}} onProgress={()=>{}}/>);capture('final-brief','Final assessment · briefing',true)
  fireEvent.click(screen.getByRole('button',{name:/Final değerlendirmesine başla/}));await act(async()=>{});capture('final-question','Final assessment · question',true)
  cache.progress.forceFinalAssessmentResult(19);await mount(<FinalAssessment onExit={()=>{}} onPassed={()=>{}} onProgress={()=>{}}/>);capture('final-pass','Final assessment · passed',true)
  cache.progress.resetFinalAssessment();cache.progress.forceFinalAssessmentResult(17);cache.progress.forceFinalAssessmentResult(17);await mount(<FinalAssessment onExit={()=>{}} onPassed={()=>{}} onProgress={()=>{}}/>);capture('final-review','Final assessment · remediation',true)
  for(const state of ['unverified','eligible','pending','issuing','queued','failed','reconciliation_required','issued']){
    const status=async()=>({eligibility:{eligible:state!=='unverified',reason:state==='unverified'?'lessons_incomplete':'eligible',lessonsCompleted:state==='unverified'?20:35,lessonsRequired:35,unitAssessmentsPassed:6,finalPassed:true,issuanceStatus:state},certificate:['unverified','eligible'].includes(state)?null:{status:state,verification_url:state==='issued'?'https://example.invalid/certificate':null,pdf_url:state==='issued'?'https://example.invalid/certificate.pdf':null},issuanceEnabled:state!=='pending'})
    await mount(<CompletionPage learnerName="Deniz" finalScore={19} units={manifest.units} onViewCourse={()=>{}} onViewFinalResult={()=>{}} certification={{status,issue:status} as never}/>);capture('completion-'+state,'Completion · '+state,true)
  }
  await mount(<div><QaCompletion learnerName="Deniz" finalScore={19} units={manifest.units} onViewCourse={()=>{}} onViewFinalResult={()=>{}}/></div>);capture('completion-internal-qa','Completion · internal QA sample',true)
  expect(network).not.toHaveBeenCalled()
  const cssFiles=['src/lesson-player/lesson-player.css','src/assessment/assessment.css','src/completion/completion-page.css','src/info/info-pages.css','src/app.css','src/auth/street-auth.css','src/street-poster.css']
  const css=cssFiles.map(f=>readFileSync(resolve(f),'utf8')).join('\n')
  const html=`<!doctype html><html lang="tr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Street Poster · Actual screen audit</title><style>${css}\n.audit-toolbar{position:relative;z-index:200;background:#fffdf6;border-bottom:1px solid #c9bfad;padding:14px 22px;font:14px Arial,sans-serif}.audit-toolbar select{max-width:100%;padding:8px;font:14px Arial,sans-serif}.audit-toolbar p{font-size:12px;margin:8px 0 0}.audit-view[hidden]{display:none}.audit-view{min-height:100vh}.audit-view .app-header{position:relative}.audit-view .rail-inner{position:static}.audit-view .curriculum-rail{position:relative;top:auto}</style></head><body><header class="audit-toolbar"><label>Actual screen <select id="audit-select">${views.map(v=>`<option value="${v.id}">${v.label}</option>`).join('')}</select></label><p>Visual fixtures rendered from the real components. Sample learner and states; inert forms, no sign-in, video playback, scoring or certificate service calls.</p></header>${views.map((v,i)=>`<div class="audit-view" id="audit-${v.id}" inert${i?' hidden':''}>${v.html}</div>`).join('')}<script>document.getElementById('audit-select').addEventListener('change',e=>{document.querySelectorAll('.audit-view').forEach(p=>p.hidden=p.id!=='audit-'+e.target.value);window.scrollTo(0,0);});</script></body></html>`
  const out=resolve('artifacts/street-poster-audit');mkdirSync(out,{recursive:true});writeFileSync(resolve(out,'index.html'),html);writeFileSync(resolve(out,'screens.json'),JSON.stringify(views.map(({id,label})=>({id,label})),null,2))
  expect(html).not.toContain('fixture-only-not-a-token');expect(html).not.toContain('<form')
  cleanup();vi.unstubAllGlobals()
})
