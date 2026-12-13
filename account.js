'use strict';

// Public project configuration only. Keep in sync with src/public-project.cjs.
(() => {
  const project = 'https://ktxtutnhtgagjdiuooed.supabase.co'
  const apikey = 'sb_publishable_e2pzFk4JNAMLlDv15T4Jzg_SbwPXtEd'
  const account = '/functions/v1/account'
  const installer = 'https://github.com/whimsyman/tidepool-downloads/releases/latest/download/Tidepool-Plus-Setup.exe'
  const byId = id => document.getElementById(id)
  const dialog = byId('account')
  const form = byId('access-form')
  const email = byId('email')
  const code = byId('code')
  const message = byId('message')
  const plusButtons = document.querySelectorAll('[data-plus]')
  const welcome = byId('account-intro').textContent
  let access = '', plan = '', emailSent = false
  let expiry, pending

  function render() {
    const member = Boolean(access)
    const plus = plan === 'Plus'
    const label = member ? plan || 'Account' : 'Sign in'
    byId('account-label').textContent = label
    byId('account-title').textContent = member ? (plan ? 'Tidepool ' + plan : 'Your account')
      : emailSent ? 'Check your email' : 'Sign in to Tidepool'
    byId('account-intro').textContent = member ? (plus
      ? 'Run the Plus installer, then sign in with this account in the app to finish AI setup.'
      : plan ? 'You have the free Solana wallet. Manage your account in the desktop app to access Plus.'
        : 'Refresh access to check which edition is available.')
      : emailSent ? 'If an account exists for ' + email.value + ', enter the one-time code from your email.' : welcome
    byId('identity').textContent = member ? email.value : ''
    byId('member').hidden = !member
    byId('account-hint').hidden = member
    byId('free-download').hidden = plus
    byId('plus-download').hidden = !plus
    form.hidden = member
    email.disabled = byId('email-field').hidden = emailSent || member
    code.disabled = byId('code-field').hidden = byId('code-options').hidden = !emailSent || member
    byId('continue').textContent = emailSent ? 'Sign in' : 'Send code'
    byId('access-note').textContent = plus ? 'Sign in again in the app to finish setup.'
      : plan === 'Free' ? 'Manage access in the desktop app.' : 'Requires an active Plus account.'
    for (const button of plusButtons) {
      button.querySelector('span').textContent = plus ? 'Download Plus' : member ? 'View account' : 'Sign in for Plus'
      button.setAttribute('aria-haspopup', 'dialog')
    }
  }

  function setBusy(value) {
    for (const button of dialog.querySelectorAll('button:not(.close)')) button.disabled = value
    email.readOnly = code.readOnly = value
    dialog.setAttribute('aria-busy', String(value))
  }

  function cancel() {
    pending?.abort()
    pending = null
    setBusy(false)
    message.textContent = code.value = ''
  }

  function clearSession() {
    cancel()
    clearTimeout(expiry)
    access = plan = email.value = ''
    emailSent = false
    render()
  }

  async function post(path, body, signal, bearer = '') {
    const headers = {apikey, 'Content-Type': 'application/json'}
    if (bearer) headers.Authorization = 'Bearer ' + bearer
    const response = await fetch(project + path, {
      method: 'POST', headers, body: JSON.stringify(body), signal,
      credentials: 'omit', cache: 'no-store', redirect: 'error', referrerPolicy: 'no-referrer'
    })
    signal.throwIfAborted()
    if (!response.ok) throw response.status
    if (response.status === 204) return
    const result = await response.json()
    signal.throwIfAborted()
    return result
  }

  async function perform(action, loading, fallback) {
    if (pending) return
    const controller = pending = new AbortController()
    const timeout = setTimeout(() => controller.abort(), 18000)
    setBusy(true)
    message.textContent = loading
    try {
      await action(controller.signal)
      if (pending === controller) message.textContent = ''
    } catch (status) {
      if (pending !== controller) return
      if (status === 401 && access) {
        clearSession()
        message.textContent = 'Session expired. Please sign in again.'
        email.focus()
        return
      }
      if (status === 403 && access) plan = ''
      message.textContent = status === 429 ? 'Please wait a minute before trying again.' : fallback
    } finally {
      clearTimeout(timeout)
      if (pending === controller) {
        pending = null
        setBusy(false)
        render()
        if (emailSent && !access) code.focus()
      }
    }
  }

  async function status(signal) {
    const state = await post(account, {action: 'status'}, signal, access)
    if (typeof state?.plus !== 'boolean') throw Error()
    plan = state.plus && (state.owner === true || state.subscribed === true) ? 'Plus' : 'Free'
  }

  function open() {
    if (!dialog.open) dialog.showModal()
    if (!access) (emailSent ? code : email).focus()
    else byId(plan === 'Plus' ? 'plus-download' : 'refresh').focus()
  }

  function send() {
    if (!email.validity.valid || access) return
    code.value = ''
    perform(async signal => {
      await post('/auth/v1/otp', {email: email.value, create_user: false}, signal)
      emailSent = true
    }, 'Requesting code…', 'Could not send a code. Use an existing desktop account and try again.')
  }

  form.addEventListener('submit', event => {
    event.preventDefault()
    if (access) return
    if (!emailSent) return send()
    perform(async signal => {
      const result = await post('/auth/v1/verify', {email: email.value, token: code.value, type: 'email'}, signal)
      if (typeof result?.access_token !== 'string' || !result.access_token || !(result.expires_in > 0)) throw Error()
      access = result.access_token
      code.value = ''
      emailSent = false
      expiry = setTimeout(() => {
        clearSession()
        if (dialog.open) {
          message.textContent = 'Your sign-in has expired. Request another code.'
          email.focus()
        }
      }, Math.min(result.expires_in, 3600) * 1000)
      render()
      await status(signal)
    }, 'Checking access…', 'Could not verify access. Check the code or refresh your account.')
  })

  function download() {
    open()
    if (plan !== 'Plus' || !access) return
    perform(async signal => {
      const result = await post(account, {action: 'installer'}, signal, access)
      // Accept only the designated Windows installer, never a generic redirect.
      if (result?.url !== installer) throw Error()
      window.location.assign(installer)
    }, 'Checking Plus access…', 'Download unavailable. Refresh access and try again.')
  }

  for (const button of document.querySelectorAll('[data-account]')) button.addEventListener('click', open)
  for (const button of plusButtons) button.addEventListener('click', download)
  byId('plus-download').addEventListener('click', download)
  byId('resend').addEventListener('click', send)
  byId('change').addEventListener('click', () => {
    clearSession()
    email.focus()
  })
  byId('refresh').addEventListener('click', () => {
    perform(status, 'Checking access…', 'Could not check access. Please try again.')
  })
  byId('logout').addEventListener('click', () => {
    const token = access
    clearSession()
    email.focus()
    if (token) {
      post('/auth/v1/logout?scope=local', {}, AbortSignal.timeout(10000), token).catch(() => {
        if (dialog.open && !access && !pending) message.textContent = 'Signed out here. The server could not confirm sign-out.'
      })
    }
  })
  byId('dismiss').addEventListener('click', () => dialog.close())
  dialog.addEventListener('close', () => access ? cancel() : clearSession())
  window.addEventListener('pagehide', clearSession)
  render()
})()
