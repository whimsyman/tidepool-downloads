'use strict';

// Public project configuration only. Keep in sync with src/public-project.cjs.
(() => {
  const project = 'https://ktxtutnhtgagjdiuooed.supabase.co'
  const apikey = 'sb_publishable_e2pzFk4JNAMLlDv15T4Jzg_SbwPXtEd'
  const account = '/functions/v1/account'
  const release = 'https://github.com/whimsyman/tidepool-downloads/releases/latest/download/'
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

  // Mac user agents can say "Intel" even on Apple silicon. Prefer an explicit
  // browser architecture hint when available and always allow a manual choice.
  const platforms = {
    windows: {name:'Windows', os:'windows', type:'Windows x64', free:'Tidepool-Setup.exe', plus:'Tidepool-Plus-Setup.exe'},
    mac: {name:'macOS', os:'mac', type:'Mac · Apple silicon', free:'Tidepool-arm64.dmg', plus:'Tidepool-Plus-arm64.dmg'},
    intel: {name:'macOS', os:'mac', type:'Mac · Intel', free:'Tidepool-x64.dmg', plus:'Tidepool-Plus-x64.dmg'},
    linux: {name:'Linux', os:'linux', type:'Linux x64', free:'Tidepool.AppImage', plus:'Tidepool-Plus.AppImage'}
  }
  const selectors = document.querySelectorAll('.platform-select')
  const hero = byId('hero-download')
  let selected = 'windows'
  let manual = false

  function choose(key) {
    if (!Object.hasOwn(platforms, key)) return
    const target = platforms[key]
    selected = key
    for (const icon of hero.querySelectorAll('[data-os]')) icon.toggleAttribute('hidden', icon.dataset.os !== target.os)
    for (const select of selectors) select.value = key
    for (const link of document.querySelectorAll('[data-free]')) link.href = release + target.free
    for (const label of document.querySelectorAll('[data-download-label]')) label.textContent = 'Download Free for ' + target.name
    for (const step of document.querySelectorAll('[data-guide]')) step.hidden = step.dataset.guide !== target.os
    byId('file-type').textContent = target.type
    if (target.os === 'mac') byId('mac-file').textContent = target.free
    setPrimary()
    byId('plus-file').textContent = target.plus
    byId('plus-download').textContent = 'Download Plus for ' + target.name
  }

  function setPrimary() {
    const target = platforms[selected]
    const plus = plan === 'Plus'
    hero.href = plus ? '#account' : release + target.free
    byId('hero-label').textContent = (plus ? 'Download Plus for ' : 'Download for ') + target.name
    byId('checksum').href = release + (plus ? target.plus : target.free) + '.sha256'
  }

  hero.addEventListener('click', event => {
    if (plan !== 'Plus') return
    event.preventDefault()
    download()
  })

  async function detectPlatform() {
    const ua = navigator.userAgent
    if (/Android|iPad|iPhone|iPod|CrOS/i.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)) {
      // The website has desktop downloads only. Keep the platform chooser
      // visible to visitors downloading for a different computer.
      choose('windows')
    } else if (/Macintosh|Mac OS X/i.test(ua)) {
      choose('mac')
      try {
        const info = await navigator.userAgentData?.getHighEntropyValues?.(['architecture'])
        if (!manual && /^x86/i.test(info?.architecture)) choose('intel')
      } catch { /* If hints are unavailable the Mac chip selector stays visible. */ }
    } else {
      choose(/Linux/i.test(ua) ? 'linux' : 'windows')
    }
  }
  for (const control of selectors) {
    control.hidden = false
    control.addEventListener('change', () => {
      manual = true
      choose(control.value)
    })
  }
  document.querySelector('.system').hidden = false
  document.querySelector('[href="#mac-help"]').addEventListener('click', () => { byId('mac-help').open = true })
  detectPlatform()

  function render() {
    setPrimary()
    const member = Boolean(access)
    const plus = plan === 'Plus'
    const label = member ? plan || 'Account' : 'Sign in'
    byId('account-label').textContent = label
    byId('account-label').parentElement.setAttribute('aria-label', plan ? 'Open Tidepool ' + plan + ' account' : label)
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
    dialog.querySelector('.platform-select').disabled = value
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
        if (emailSent && !access) {
          code.focus()
          code.select()
        } else if (dialog.open && access) {
          byId(plan === 'Plus' ? 'plus-download' : plan ? 'free-download' : 'refresh').focus()
        }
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
    if (window.top !== window.self) {
      form.hidden = true
      message.textContent = 'Open tidepool.justloofy.dev directly to sign in.'
      return
    }
    if (!access) (emailSent ? code : email).focus()
    else byId(plan === 'Plus' ? 'plus-download' : 'refresh').focus()
  }

  function send() {
    if (window.top !== window.self || !email.validity.valid || access) return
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
    const target = platforms[selected]
    perform(async signal => {
      const result = await post(account, {action: 'installer'}, signal, access)
      // The server authorizes the canonical Windows URL. Only the filename
      // may change, from our own fixed list. Ignore all other destinations.
      if (result?.url !== release + platforms.windows.plus) throw Error()
      window.location.assign(release + target.plus)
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
