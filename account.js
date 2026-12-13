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
  const password = byId('password')
  const confirmPassword = byId('confirm-password')
  const remember = byId('remember')
  const reveal = byId('reveal')
  const canSignIn = window.isSecureContext && window.top === window.self
  const message = byId('message')
  const plusButtons = document.querySelectorAll('[data-plus]')
  const welcome = byId('account-intro').textContent
  const sessionKey = 'tidepool.session.v1'
  let session = null, saved = false, plan = ''
  let expiry, previewExpiry, pending, navigationRequest
  let signingUp = false, adminOpen = false, billingChange = null
  let accountState = null

  // Mac user agents can say "Intel" even on Apple silicon. Prefer an explicit
  // browser architecture hint when available and always allow a manual choice.
  const platforms = {
    windows: {name:'Windows', os:'windows', arch:'x64', format:'EXE', free:'Tidepool-Setup.exe', plus:'Tidepool-Plus-Setup.exe'},
    mac: {name:'macOS', os:'mac', arch:'Apple silicon', format:'DMG', free:'Tidepool-arm64.dmg', plus:'Tidepool-Plus-arm64.dmg'},
    intel: {name:'macOS', os:'mac', arch:'Intel', format:'DMG', free:'Tidepool-x64.dmg', plus:'Tidepool-Plus-x64.dmg'},
    linux: {name:'Linux', os:'linux', arch:'x64', format:'AppImage', free:'Tidepool.AppImage', plus:'Tidepool-Plus.AppImage'}
  }
  const selectors = document.querySelectorAll('.platform-select')
  const hero = byId('hero-download')
  let selected = 'windows'
  let manual = false

  const chooser = document.querySelector('.download-switch')
  const toggle = byId('all-downloads')
  const options = byId('download-options')
  const rows = Object.entries(platforms).map(([key, target]) => {
    const link = document.createElement('a')
    link.dataset.platform = key
    const icon = hero.querySelector('[data-os="' + target.os + '"]').cloneNode(true)
    icon.removeAttribute('hidden')
    const name = document.createElement('span')
    name.textContent = target.name
    const details = document.createElement('small')
    details.textContent = target.arch + ' · ' + target.format
    link.append(icon, name, details)
    link.addEventListener('click', event => {
      manual = true
      choose(key)
      showDownloads(false, true)
      if (plan === 'Plus') {
        event.preventDefault()
        download()
      }
    })
    options.append(link)
    return link
  })

  function showDownloads(open, returnFocus = false) {
    if (returnFocus) toggle.focus({preventScroll:true})
    toggle.setAttribute('aria-expanded', String(open))
    options.inert = !open
    if (open && options.getBoundingClientRect().bottom + 16 > window.innerHeight) {
      options.scrollIntoView({block:'nearest'})
    }
  }
  toggle.addEventListener('click', () => showDownloads(options.inert))
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && !options.inert) {
      event.preventDefault()
      showDownloads(false, true)
    }
  })
  chooser.addEventListener('keydown', event => {
    if (!['ArrowDown','ArrowUp','Home','End'].includes(event.key)) return
    if (options.inert && ['Home','End'].includes(event.key)) return
    event.preventDefault()
    if (options.inert) showDownloads(true)
    const current = rows.indexOf(document.activeElement)
    let next = current + (event.key === 'ArrowUp' ? -1 : 1)
    if (event.key === 'Home') next = 0
    if (event.key === 'End' || (current === -1 && event.key === 'ArrowUp')) next = rows.length - 1
    rows[(next + rows.length) % rows.length].focus()
  })
  function dismissDownloads(event) {
    if (!options.inert && !chooser.contains(event.target)) showDownloads(false)
  }
  document.addEventListener('pointerdown', dismissDownloads)
  document.addEventListener('focusin', dismissDownloads)
  window.addEventListener('blur', () => showDownloads(false))
  chooser.hidden = false

  function choose(key) {
    if (!Object.hasOwn(platforms, key)) return
    const target = platforms[key]
    selected = key
    for (const icon of hero.querySelectorAll('[data-os]')) icon.toggleAttribute('hidden', icon.dataset.os !== target.os)
    for (const select of selectors) select.value = key
    for (const link of document.querySelectorAll('[data-free]')) link.href = release + target.free
    for (const label of document.querySelectorAll('[data-download-label]')) label.textContent = 'Download Free for ' + target.name
    for (const step of document.querySelectorAll('[data-guide]')) step.hidden = step.dataset.guide !== target.os
    byId('file-type').textContent = target.name + ' ' + target.arch
    byId('file-ext').textContent = target.free.slice(target.free.lastIndexOf('.'))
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
    for (const link of rows) {
      const item = platforms[link.dataset.platform]
      link.href = plus ? '#account' : release + item.free
      link.setAttribute('aria-current', String(link.dataset.platform === selected))
      link.setAttribute('aria-label', 'Download Tidepool ' + (plus ? 'Plus' : 'Free') + ' for ' + item.name + ' ' + item.arch + ', ' + item.format)
    }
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
  document.querySelector('[href="#mac-help"]').addEventListener('click', () => { byId('mac-help').open = true })
  detectPlatform()

  function hasPrice() {
    return accountState?.priceCents === 999 && accountState.currency === 'usd' && accountState.mode === 'live'
  }

  function previewActive(state = accountState) {
    return state?.preview === true && state.previewOpen === true && state.previewEnded === false &&
      state.plus === true && !state.owner && !state.subscribed &&
      Number.isSafeInteger(state.previewThrough) && state.previewThrough > Date.now()
  }

  function canSubscribe() {
    return plan === 'Free' && hasPrice() && accountState.canCheckout === true &&
      accountState.previewEnded === true && !accountState.preview && !accountState.previewOpen &&
      accountState.billingEnabled === true && accountState.billingReady === true &&
      accountState.knowledgeAvailable === true && !accountState.owner && !accountState.subscribed
  }

  function canChangeBilling() {
    const state = accountState
    if (state?.owner !== true) return false
    // An owner must always be able to pause new sales, even if readiness changes.
    return state.billingEnabled === true || (state.billingEnabled === false && hasPrice() &&
      state.previewEnded === true && state.knowledgeAvailable === true && state.billingReady === true)
  }

  function renderSubscription() {
    const state = accountState
    const offer = canSubscribe()
    const portal = state?.canManage === true
    byId('subscription').hidden = !state
    byId('subscribe').hidden = !offer
    byId('manage-billing').hidden = !portal
    byId('billing-hint').hidden = !offer && !portal
    byId('plan-name').textContent = 'Tidepool ' + plan
    byId('plan-state').textContent = state?.owner ? 'Owner' : state?.subscribed ? 'Paid' : previewActive() ? 'Free preview' : 'Free'
    let detail = 'Your wallet and charts are free. Plus subscriptions are currently closed.'
    if (state?.owner) detail = 'Your owner account includes Plus access.'
    else if (state?.subscribed) {
      const date = new Date(state.paidThrough)
      detail = Number.isFinite(date.getTime()) && state.paidThrough > 0
        ? 'Plus access is paid through ' + date.toLocaleDateString(undefined, {dateStyle:'long'}) + '.'
        : 'Your Plus subscription is active.'
    } else if (previewActive()) {
      detail = 'Try Plus free until Tidepool reaches 50 registered accounts. Then you keep your wallet and charts. You won’t be charged unless you subscribe.'
    } else if (offer) {
      detail = 'The free preview has ended. Get Plus for $9.99 USD per month. Renews monthly until canceled.'
    } else if (state?.previewEnded) {
      detail = 'The free Plus preview has ended. Your wallet and charts stay free. New subscriptions are currently closed.'
    }
    byId('plan-detail').textContent = state ? detail : ''
    byId('billing-hint').textContent = portal
      ? 'View invoices, change your payment method or cancel at the end of your paid period in Stripe.'
      : 'Review your subscription and payment details in Stripe before you pay.'
  }

  function renderOwner() {
    const state = accountState
    const owner = state?.owner === true
    byId('open-admin').hidden = byId('admin-shortcut').hidden = !owner
    byId('owner-panel').hidden = !adminOpen
    byId('session-footer').hidden = adminOpen || signingUp
    const on = owner && state.billingEnabled === true
    const toggle = byId('billing-toggle')
    toggle.disabled = Boolean(pending) || !canChangeBilling() || billingChange !== null
    toggle.setAttribute('aria-checked', String(on))
    toggle.querySelector('span').textContent = on ? 'On' : 'Off'
    byId('billing-confirmation').hidden = billingChange === null
    byId('confirm-billing').disabled = Boolean(pending) || billingChange === null || !canChangeBilling()
    byId('confirm-billing').textContent = billingChange ? 'Enable checkout' : 'Pause checkout'
    byId('confirm-copy').textContent = billingChange
      ? 'Allow new Plus subscriptions at $9.99 USD per month? Each customer chooses whether to pay.'
      : 'Stop creating checkout links? Existing subscriptions keep renewing. Links already issued can work for up to 35 minutes.'
    const users = owner ? state.verifiedUsers : 0
    byId('owner-users').textContent = owner ? users.toLocaleString() + ' / 50' : ''
    byId('owner-subs').textContent = owner ? state.activeSubscribers.toLocaleString() : ''
    const reached = owner && state.previewEnded === true
    byId('user-progress').value = reached ? 50 : Math.min(users, 50)
    let sales = 'New subscriptions are paused. The free preview stays closed.'
    if (on) sales = 'Checkout is enabled. Pausing it leaves current subscriptions in place.'
    else if (owner && state.autoCheckout) {
      sales = reached
        ? 'The free preview has ended. Checkout will open automatically once Stripe and the shared model are ready.'
        : 'Members get Plus free until account 50. The preview then ends and checkout opens automatically once all requirements are met. Nobody is charged automatically.'
    }
    byId('sale-detail').textContent = owner ? sales : ''
    function requirement(id, ready, waiting) {
      const el = byId(id)
      el.textContent = owner ? ready ? 'Ready' : waiting : ''
      el.classList.toggle('ready', Boolean(ready))
    }
    requirement('user-gate', reached, (50 - users) + ' more needed')
    requirement('model-gate', owner && state.knowledgeAvailable, 'Publish in desktop')
    requirement('stripe-gate', owner && state.billingReady && hasPrice(), 'Check setup & approval')
  }

  function render() {
    setPrimary()
    const member = Boolean(session)
    const plus = plan === 'Plus'
    const label = member ? plan || (pending ? 'Checking…' : 'Account') : 'Sign in'
    if (!accountState?.owner) adminOpen = false
    if (!adminOpen) billingChange = null
    byId('signup').hidden = member || !canSignIn
    byId('user-icon').hidden = !member
    byId('account-label').textContent = label
    byId('account-label').parentElement.setAttribute('aria-label', plan ? 'Open Tidepool ' + plan + ' account' : label)
    byId('account-title').textContent = adminOpen ? 'Admin panel' : member ? 'Your account'
      : signingUp ? 'Create your account' : 'Sign in to Tidepool'
    byId('account-intro').textContent = adminOpen ? 'Manage Plus subscriptions for Tidepool.'
      : member ? (plan ? '' : pending ? 'Checking your access…' : 'Refresh access to see your plan.')
        : signingUp ? 'Start free. Members can preview Plus until Tidepool reaches 50 registered accounts. No card required.' : welcome
    byId('account-intro').hidden = member && Boolean(plan) && !adminOpen
    byId('identity').textContent = member ? email.value : ''
    byId('session-note').textContent = !member ? 'On a shared computer, turn this off.'
      : saved ? 'You’ll stay signed in on this device.'
        : 'This sign-in lasts until you leave or reload this page.'
    byId('member').hidden = !member || adminOpen
    byId('account-hint').hidden = member || !canSignIn
    byId('switch-hint').textContent = signingUp ? 'Already a member?' : 'New to Tidepool?'
    byId('switch-auth').textContent = signingUp ? 'Sign in' : 'Create account'
    byId('continue').textContent = signingUp ? 'Create account' : 'Sign in'
    byId('terms-hint').hidden = !signingUp
    byId('password-hint').hidden = signingUp
    byId('confirm-field').hidden = !signingUp
    confirmPassword.disabled = member || !signingUp || !canSignIn
    confirmPassword.required = signingUp
    password.autocomplete = signingUp ? 'new-password' : 'current-password'
    password.minLength = signingUp ? 8 : 1
    password.placeholder = signingUp ? '8+ characters' : ''
    renderSubscription()
    renderOwner()
    byId('free-download').hidden = plus
    byId('plus-download').hidden = !plus
    form.hidden = member || !canSignIn
    email.disabled = password.disabled = form.hidden
    byId('access-note').textContent = previewActive() ? 'Free preview until Tidepool reaches 50 registered accounts.'
      : plus ? 'Sign in again in the app to finish setup.'
        : plan === 'Free' ? (canSubscribe() ? '$9.99 USD per month. Cancel through Stripe.' : 'New Plus subscriptions are currently closed.')
          : 'The free Plus preview ends at 50 registered accounts. Sign in to check access.'
    for (const button of plusButtons) {
      button.querySelector('span').textContent = plus ? 'Download Plus' : member ? 'View account' : 'Sign in for Plus'
      button.setAttribute('aria-haspopup', 'dialog')
    }
  }

  function setBusy(value) {
    for (const button of dialog.querySelectorAll('button:not(.close, #logout)')) button.disabled = value
    dialog.querySelector('.platform-select').disabled = value
    email.readOnly = password.readOnly = confirmPassword.readOnly = value
    remember.disabled = value
    dialog.setAttribute('aria-busy', String(value))
  }

  function cancel() {
    pending?.abort()
    pending = null
    setBusy(false)
    clearPassword()
    message.textContent = ''
  }

  function clearSession(forget = false) {
    cancel()
    clearTimeout(expiry)
    clearTimeout(previewExpiry)
    if (forget && saved && readSaved()?.refresh === session.refresh) {
      try { localStorage.removeItem(sessionKey) } catch { /* Storage is blocked. */ }
    }
    session = null
    saved = false
    signingUp = false
    accountState = null
    byId('stripe-help').open = false
    plan = email.value = ''
    render()
  }

  const validToken = value => typeof value === 'string' && /^[\x21-\x7e]{1,16384}$/.test(value)

  function readSaved() {
    if (!canSignIn) return null
    try {
      const raw = localStorage.getItem(sessionKey)
      if (!raw) return null
      const item = JSON.parse(raw)
      if (validToken(item?.access) && validToken(item.refresh) && Number.isSafeInteger(item.expiresAt)) {
        return {access:item.access, refresh:item.refresh, expiresAt:item.expiresAt}
      }
    } catch { /* Malformed session or browser storage disabled. */ }
    try { localStorage.removeItem(sessionKey) } catch { /* Sign-in still works in memory. */ }
    return null
  }

  function acceptSession(result, persist) {
    if (!validToken(result?.access_token) || !validToken(result.refresh_token) ||
        !Number.isFinite(result.expires_in) || result.expires_in <= 0) throw Error()
    // Keep only the two Supabase tokens and their renewal time. Account
    // identity and Plus access always come from the authenticated status call.
    session = {
      access: result.access_token, refresh: result.refresh_token,
      expiresAt: Date.now() + Math.floor(Math.min(3600, result.expires_in) * 1000)
    }
    saved = false
    if (persist) {
      try {
        localStorage.setItem(sessionKey, JSON.stringify(session))
        saved = true
      } catch {
        try { localStorage.removeItem(sessionKey) } catch { /* Memory only. */ }
      }
    }
  }

  function restore() {
    const current = readSaved()
    if (session && (!saved || (current?.refresh === session.refresh && current.access === session.access))) return
    if (!current && !session) return
    clearSession()
    if (!current) return
    session = current
    saved = true
    checkAccess()
    render()
  }

  async function post(path, body, signal, bearer = '') {
    const headers = {apikey, 'Content-Type': 'application/json'}
    if (bearer) headers.Authorization = 'Bearer ' + bearer
    const request = fetch(project + path, {
      method: 'POST', headers, body: JSON.stringify(body), signal,
      credentials: 'omit', cache: 'no-store', redirect: 'error', referrerPolicy: 'no-referrer'
    })
    body = null
    const response = await request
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
      if (status === 401 && session) {
        clearSession(true)
        message.textContent = 'Session expired. Please sign in again.'
        if (dialog.open) email.focus()
        return
      }
      if (status === 403 || action === statusCheck || action === updateBilling) {
        accountState = null
        plan = ''
      }
      message.textContent = status === 429 ? 'Please wait a minute before trying again.'
        : action === updateBilling ? fallback
        : session && !plan ? 'Refresh access to check which edition is available.'
          : fallback
    } finally {
      clearTimeout(timeout)
      if (pending === controller) {
        pending = null
        setBusy(false)
        render()
        if (dialog.open && adminOpen) {
          byId(byId('billing-toggle').disabled ? 'admin-refresh' : 'billing-toggle').focus()
        } else if (dialog.open && !session) {
          password.focus()
        } else if (dialog.open && session) {
          byId(plan === 'Plus' ? 'plus-download' : plan ? 'free-download' : 'refresh').focus()
        }
      }
    }
  }

  async function renew(signal) {
    // Supabase rotates refresh tokens. Only one tab should redeem a token,
    // and a late response must never undo a sign-out or account change.
    const refresh = session.refresh
    function stillCurrent() {
      signal.throwIfAborted()
      if (saved && readSaved()?.refresh !== refresh) {
        restore()
        throw Error()
      }
    }
    async function rotate() {
      stillCurrent()
      let result
      try {
        result = await post('/auth/v1/token?grant_type=refresh_token', {refresh_token:refresh}, signal)
      } catch (error) {
        stillCurrent()
        if ([400, 401, 403].includes(error)) throw 401
        throw error
      }
      stillCurrent()
      acceptSession(result, saved)
    }
    if (saved && navigator.locks) await navigator.locks.request(sessionKey, {signal}, rotate)
    else await rotate()
  }

  async function accountRequest(action, signal, options = {}) {
    const request = () => post(account, {action, ...options}, signal, session.access)
    if (session.expiresAt > Date.now() + 30000) {
      try { return await request() } catch (error) {
        if (error !== 401) throw error
      }
    }
    await renew(signal)
    signal.throwIfAborted()
    return request()
  }

  // Access, owner privileges and billing controls come only from the server.
  // Neither stored credentials nor a return from Stripe grant a plan.
  function applyStatus(state) {
    if (typeof state?.plus !== 'boolean' || typeof state.owner !== 'boolean' ||
        typeof state.subscribed !== 'boolean' || (state.owner &&
          (!Number.isSafeInteger(state.verifiedUsers) || !Number.isSafeInteger(state.activeSubscribers) ||
           typeof state.billingEnabled !== 'boolean' || state.threshold !== 50))) throw Error()
    accountState = state
    billingChange = null
    if (typeof state.email === 'string') email.value = state.email
    const preview = previewActive(state)
    plan = state.plus && (state.owner || state.subscribed || preview) ? 'Plus' : 'Free'
    clearTimeout(expiry)
    clearTimeout(previewExpiry)
    // A preview is a short server lease. Reloading, hiding the tab or losing
    // connectivity must never extend it beyond the server's deadline.
    const deadline = preview ? Math.min(session.expiresAt, state.previewThrough) : session.expiresAt
    if (preview) previewExpiry = setTimeout(endStalePreview, state.previewThrough - Date.now())
    expiry = setTimeout(() => {
      if (!document.hidden) checkAccess()
    }, Math.max(15000, deadline - Date.now() - 30000))
  }

  function endStalePreview() {
    if (accountState?.preview !== true || previewActive()) return false
    accountState = null
    plan = ''
    render()
    return true
  }

  async function statusCheck(signal) {
    const state = await accountRequest('status', signal)
    signal.throwIfAborted()
    applyStatus(state)
  }

  function checkAccess() {
    if (session) perform(statusCheck, 'Checking access…', 'Could not check access. Please try again.')
  }

  function open() {
    if (!dialog.open) dialog.showModal()
    if (!canSignIn) {
      form.hidden = true
      message.textContent = 'Open tidepool.justloofy.dev directly to sign in.'
      return
    }
    if (!session) email.focus()
    else byId(plan === 'Plus' ? 'plus-download' : 'refresh').focus()
  }

  function setAuthMode(create) {
    if (session || pending || !canSignIn) return
    clearPassword()
    signingUp = create
    message.textContent = ''
    render()
    open()
    dialog.scrollTop = 0
  }

  byId('signup').addEventListener('click', () => setAuthMode(true))
  byId('switch-auth').addEventListener('click', () => setAuthMode(!signingUp))

  function showPassword(visible) {
    password.type = confirmPassword.type = visible ? 'text' : 'password'
    reveal.textContent = visible ? 'Hide' : 'Show'
    reveal.setAttribute('aria-label', visible ? 'Hide password' : 'Show password')
  }

  function clearPassword() {
    password.value = confirmPassword.value = ''
    showPassword(false)
  }

  reveal.addEventListener('click', () => showPassword(password.type === 'password'))
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) showPassword(false)
    else if (session) {
      endStalePreview()
      if (!plan || session.expiresAt <= Date.now() + 30000 ||
          (accountState?.preview && accountState.previewThrough <= Date.now() + 30000)) checkAccess()
    }
  })

  form.addEventListener('submit', event => {
    event.preventDefault()
    if (!canSignIn || !dialog.open || session || pending) {
      clearPassword()
      return
    }
    const create = signingUp
    if (create && (password.value.length < 8 || password.value !== confirmPassword.value)) {
      const short = password.value.length < 8
      message.textContent = short ? 'Choose at least 8 characters.' : 'The passwords don’t match. Enter them again.'
      showPassword(false)
      confirmPassword.value = ''
      const field = short ? password : confirmPassword
      field.focus()
      return
    }
    perform(async signal => {
      // Submit directly to Supabase. Clear the input before waiting for the
      // response, including on slow connections and authentication failures.
      const request = post(create ? '/auth/v1/signup' : '/auth/v1/token?grant_type=password', {
        email: email.value.trim(), password: password.value
      }, signal)
      clearPassword()
      const result = await request
      signal.throwIfAborted()
      if (create && !result?.access_token) {
        signingUp = false
        throw Error()
      }
      acceptSession(result, remember.checked)
      signingUp = false
      render()
      await statusCheck(signal)
    }, create ? 'Creating your account…' : 'Signing in…', create
      ? 'Could not finish registration. Check your email address, try a stronger password or sign in if you already have an account.'
      : 'Could not sign in. Check your email and password and try again.')
  })

  function download() {
    open()
    if (endStalePreview()) return checkAccess()
    if (plan !== 'Plus' || !session) return
    const target = platforms[selected]
    perform(async signal => {
      navigationRequest = signal
      const result = await accountRequest('installer', signal)
      signal.throwIfAborted()
      // The server authorizes the canonical Windows URL. Only the filename
      // may change, from our own fixed list. Ignore all other destinations.
      if (result?.url !== release + platforms.windows.plus) throw Error()
      window.location.assign(release + target.plus)
    }, 'Checking Plus access…', 'Download unavailable. Refresh access and try again.')
  }

  function stripe(action) {
    const checkout = action === 'checkout'
    if (!session || adminOpen || !dialog.open || pending ||
        (checkout ? !canSubscribe() : accountState?.canManage !== true)) return
    perform(async signal => {
      navigationRequest = signal
      const {url} = await accountRequest(action, signal)
      signal.throwIfAborted()
      const prefix = checkout ? 'https://checkout.stripe.com/c/pay/' : 'https://billing.stripe.com/p/session/'
      if (typeof url !== 'string' || !url.startsWith(prefix) || url.length <= prefix.length ||
          !new URL(url).href.startsWith(prefix)) throw Error()
      window.location.assign(url)
    }, 'Opening Stripe…', checkout ? 'Checkout unavailable. Refresh access and check your current plan.'
      : 'Could not open your subscription. Refresh access and try again.')
  }
  byId('subscribe').addEventListener('click', () => stripe('checkout'))
  byId('manage-billing').addEventListener('click', () => stripe('portal'))

  function viewAdmin(show) {
    if (!session || !accountState?.owner || pending) return
    adminOpen = show
    billingChange = null
    message.textContent = ''
    render()
    if (!dialog.open) dialog.showModal()
    byId(show ? 'back-account' : 'open-admin').focus({preventScroll:true})
    dialog.scrollTop = 0
  }
  for (const id of ['open-admin','admin-shortcut']) byId(id).addEventListener('click', () => viewAdmin(true))
  byId('back-account').addEventListener('click', () => viewAdmin(false))
  byId('admin-refresh').addEventListener('click', checkAccess)
  byId('billing-toggle').addEventListener('click', () => {
    if (!adminOpen || pending || !canChangeBilling() || billingChange !== null) return
    billingChange = !accountState.billingEnabled
    renderOwner()
    byId('cancel-billing').focus()
  })
  byId('cancel-billing').addEventListener('click', () => {
    billingChange = null
    renderOwner()
    byId('billing-toggle').focus()
  })
  async function updateBilling(signal) {
    const enabled = billingChange
    billingChange = null
    renderOwner()
    const result = await accountRequest('setBilling', signal, {enabled})
    signal.throwIfAborted()
    if (!result?.owner || result.billingEnabled !== enabled) throw Error()
    applyStatus(result)
  }
  byId('confirm-billing').addEventListener('click', () => {
    if (!dialog.open || !adminOpen || pending || !canChangeBilling() ||
        billingChange !== !accountState.billingEnabled) return
    perform(updateBilling, 'Saving checkout settings…', 'Could not confirm the change. Refresh access to check the current setting.')
  })

  for (const button of document.querySelectorAll('[data-account]')) button.addEventListener('click', open)
  for (const button of plusButtons) button.addEventListener('click', download)
  byId('plus-download').addEventListener('click', download)
  byId('refresh').addEventListener('click', checkAccess)
  byId('logout').addEventListener('click', () => {
    const token = session?.access
    clearSession(true)
    email.focus()
    if (token) {
      post('/auth/v1/logout?scope=local', {}, AbortSignal.timeout(10000), token).catch(() => {
        if (dialog.open && !session && !pending) message.textContent = 'Signed out here. The server could not confirm sign-out.'
      })
    }
  })
  function dismiss() {
    // Cancel an unfinished login or download, but let token rotation and
    // edition checks finish even when the account panel is closed.
    if (!session) clearSession()
    else if (pending && pending.signal === navigationRequest) cancel()
    else if (!pending) message.textContent = ''
    adminOpen = false
    render()
    dialog.close()
  }
  byId('dismiss').addEventListener('click', dismiss)
  dialog.addEventListener('cancel', event => {
    event.preventDefault()
    dismiss()
  })
  window.addEventListener('storage', event => {
    if (event.key === sessionKey || event.key === null) restore()
  })
  window.addEventListener('online', () => { if (!plan) checkAccess() })
  window.addEventListener('pagehide', () => clearSession())
  window.addEventListener('pageshow', event => { if (event.persisted) restore() })
  render()
  restore()
  function openAccountLink() {
    const create = location.hash === '#signup'
    if (!create && location.hash !== '#account') return
    history.replaceState(null, '', location.pathname)
    if (create && !session && canSignIn) setAuthMode(true)
    else open()
  }
  window.addEventListener('hashchange', openAccountLink)
  openAccountLink()
})()
