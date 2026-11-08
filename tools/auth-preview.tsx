import React from 'react'
import { mkdirSync, writeFileSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import AuthEntry from '../src/auth/AuthEntry'
import ProfileCompletion from '../src/auth/ProfileCompletion'
import PasswordReset from '../src/auth/PasswordReset'
import type { AuthContextValue } from '../src/auth/AuthProvider'
import { createEntryFlow } from '../src/auth/auth-entry-state'

const mocks = vi.hoisted(() => ({ auth: vi.fn(), profile: vi.fn(), password: vi.fn() }))
vi.mock('../src/auth/AuthProvider', () => ({ useAuth: mocks.auth }))
vi.mock('../src/auth/LearnerProfileProvider', async original => ({ ...await original<typeof import('../src/auth/LearnerProfileProvider')>(), useLearnerProfile: mocks.profile }))
vi.mock('../src/lib/supabase', () => ({ supabase: { auth: {
  signUp: async () => ({ data: { user: { identities: [{}] }, session: null }, error: null }),
  signInWithPassword: async () => ({ error: { code: 'invalid_credentials' } }),
  resetPasswordForEmail: async () => ({ error: null }),
  resend: async () => ({ error: null }),
  signInWithOAuth: async () => ({ error: null }),
} } }))
vi.mock('../src/auth/password-recovery', () => ({ updatePasswordForAccessToken: mocks.password }))
vi.mock('../src/auth/registration-draft', () => ({ saveRegistrationDraft: () => true, readRegistrationDraft: () => null, clearRegistrationDraft: () => undefined }))

it('generates an inert gallery from the real components without any network request', async () => {
  const network = vi.fn(() => { throw new Error('Network is forbidden in the auth preview generator') })
  vi.stubGlobal('fetch', network)
  const auth: AuthContextValue = {
    session: null, user: null, isLoading: false, error: null,
    initializationStatus: 'ready', callbackStatus: 'none', recoveryStatus: 'idle',
    signOut: async () => true, restartAuthentication: () => undefined,
    entryFlow: createEntryFlow(), finishPasswordRecovery: () => undefined,
  }
  mocks.auth.mockImplementation(() => auth)
  mocks.password.mockResolvedValue(true)
  const views: { id: string; label: string; html: string }[] = []
  const capture = (id: string, label: string) => {
    const source = document.querySelector('main')!
    const clone = source.cloneNode(true) as HTMLElement
    clone.querySelectorAll('form').forEach(form => {
      const div = document.createElement('div')
      div.className = form.className
      div.innerHTML = form.innerHTML
      // Keep the form's layout without retaining a submittable form.
      if (!div.className) div.className = 'snapshot-form'
      form.replaceWith(div)
    })
    clone.querySelectorAll('input').forEach(input => {
      input.removeAttribute('name')
      input.removeAttribute('autocomplete')
      if (input.type === 'password') input.removeAttribute('value')
      input.tabIndex = -1
    })
    clone.querySelectorAll('[id]').forEach(node => node.removeAttribute('id'))
    clone.querySelectorAll('label[for]').forEach(node => node.removeAttribute('for'))
    clone.querySelectorAll('[aria-labelledby], [aria-describedby]').forEach(node => {
      node.removeAttribute('aria-labelledby'); node.removeAttribute('aria-describedby')
    })
    clone.querySelectorAll('a').forEach(anchor => { anchor.removeAttribute('href'); anchor.tabIndex = -1 })
    clone.querySelectorAll('button').forEach(button => { button.type = 'button'; button.tabIndex = -1 })
    views.push({ id, label, html: clone.outerHTML })
  }
  const email = () => fireEvent.change(screen.getByLabelText('E-posta adresi'), { target: { value: 'learner@example.invalid' } })

  render(<AuthEntry />)
  capture('login', '1. Giriş')
  email()
  fireEvent.change(screen.getByLabelText('Parola', { exact: true }), { target: { value: 'preview-only-password' } })
  fireEvent.submit(screen.getByRole('form'))
  await screen.findByRole('alert')
  capture('login-error', '2. Hatalı giriş')
  cleanup(); auth.entryFlow.reset()

  render(<AuthEntry initialMode="signup" />)
  capture('signup', '3. Yeni hesap')
  email()
  fireEvent.change(screen.getByLabelText('Ad', { exact: true }), { target: { value: 'Deniz' } })
  fireEvent.change(screen.getByLabelText('Soyad'), { target: { value: 'Yılmaz' } })
  fireEvent.change(screen.getByLabelText('Parola', { exact: true }), { target: { value: 'preview-only-password' } })
  fireEvent.click(screen.getByLabelText(/Kullanım Koşulları/))
  fireEvent.submit(screen.getByRole('form'))
  await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('İsteğin alındı'))
  capture('confirmation', '4. E-posta doğrulama')
  cleanup(); auth.entryFlow.reset()

  render(<AuthEntry initialMode="forgot" />)
  capture('forgot', '5. Parolamı unuttum')
  email(); fireEvent.submit(screen.getByRole('form'))
  await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('Bu adresle bir hesap varsa'))
  capture('reset-email', '6. Sıfırlama e-postası')
  cleanup(); auth.entryFlow.reset()

  auth.user = { id: 'preview-only-user', email: 'learner@example.invalid', app_metadata: { provider: 'google' }, user_metadata: { given_name: 'Deniz', family_name: 'Yılmaz' } } as AuthContextValue['user']
  auth.session = { access_token: 'preview-only-token', user: auth.user } as AuthContextValue['session']
  mocks.profile.mockReturnValue({ status: 'incomplete', profile: null, enrollment: null, error: null, isSubmitting: false, submit: async () => false, retry: () => undefined, signOut: async () => undefined })
  render(<ProfileCompletion />)
  capture('google-details', '7. Google sonrası bilgiler')
  cleanup()

  render(<PasswordReset />)
  capture('new-password', '8. Yeni parola')
  fireEvent.change(screen.getByLabelText('Yeni parola'), { target: { value: 'preview-only-password' } })
  fireEvent.change(screen.getByLabelText('Yeni parolayı tekrar yaz'), { target: { value: 'preview-only-password' } })
  fireEvent.submit(screen.getByRole('form'))
  await screen.findByText('Parolan güncellendi')
  capture('reset-success', '9. Parola güncellendi')
  cleanup()
  expect(network).not.toHaveBeenCalled()

  const css = ['src/app.css', 'src/auth/street-auth.css', 'src/street-poster.css'].map(file => readFileSync(resolve(file), 'utf8')).join('\n')
  const html = `<!doctype html><html lang="tr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>MMA Academy · Giriş ekranları önizlemesi</title><style>${css}
.preview-bar{padding:18px 24px;background:#fff;border-bottom:1px solid #e6e2db}.preview-bar h1{font-size:18px;margin:0 0 5px}.preview-bar p{font-size:13px;margin:0;color:#555}.preview-bar nav{display:flex;flex-wrap:wrap;gap:8px;margin-top:14px}.preview-bar button{border:1px solid #d8d3ca;background:#fff;border-radius:6px;padding:8px 12px;font-size:12px}.preview-bar button[aria-pressed=true]{background:#ffa400;border-color:#ffa400;color:#171717}.preview-panel[hidden]{display:none}.preview-panel{pointer-events:none}.preview-panel .auth-page{min-height:0}.snapshot-form{display:grid;gap:10px}.auth-flow .snapshot-form>label{margin-top:2px}.auth-flow .snapshot-form .field-row label{margin-top:2px}
</style></head><body><header class="preview-bar"><h1>Giriş ekranlarını incele</h1><p>Görsel önizleme · Örnek bilgiler kullanılır. E-posta gönderilmez, oturum açılmaz. Form düğmeleri bu sayfada çalışmaz.</p><nav aria-label="Önizleme ekranı">${views.map((v, i) => `<button type="button" data-screen="${v.id}" aria-controls="${v.id}" aria-pressed="${i === 0}">${v.label}</button>`).join('')}</nav></header>${views.map((v,i) => `<section class="preview-panel" id="${v.id}" aria-label="${v.label}" inert${i ? ' hidden' : ''}>${v.html}</section>`).join('')}<script>
document.querySelectorAll('[data-screen]').forEach(button=>button.addEventListener('click',()=>{document.querySelectorAll('.preview-panel').forEach(panel=>panel.hidden=panel.id!==button.dataset.screen);document.querySelectorAll('[data-screen]').forEach(item=>item.setAttribute('aria-pressed',String(item===button)));window.scrollTo({top:0});}));
</script></body></html>`
  expect(html).not.toContain('preview-only-password')
  expect(html).not.toContain('<form')
  expect(html).not.toContain('src/main.tsx')
  expect(html).not.toContain('preview-only-token')
  expect(html).not.toMatch(/<(?:script[^>]+src|link[^>]+modulepreload)|\son(?:click|submit)=|VITE_/i)
  expect(views).toHaveLength(9)
  const out = resolve('artifacts/auth-preview')
  mkdirSync(out, { recursive: true })
  writeFileSync(resolve(out, 'index.html'), html)
  vi.unstubAllGlobals()
})
