import {
  PORTAL_CONFIG,
  SAMPLE_CREDENTIALS,
  getSession,
  saveSession,
  clearSession,
  validateCaptcha,
  formatTimestamp,
  normalizeSourceLabel,
  formatValue,
  statusLabel,
  fetchUpdate,
  fetchEntity,
  fetchAudit,
  fetchTrace,
  fetchRetry,
  fetchReconcile,
  fetchReject,
  fetchApprove,
} from './shared/portal-common.js';

const { useState, useEffect, useCallback, useMemo } = React;
const portalKey = document.body.dataset.portal || 'sws';
const portal = PORTAL_CONFIG[portalKey] || PORTAL_CONFIG.sws;

// ── Per-portal officer credentials ──────────────────────────────────────────
const PORTAL_OFFICER_IDS = {
  factory:    'officer_fac@gov.in',
  factories:  'officer_fac@gov.in',
  shop:       'officer_se@gov.in',
};

function getPortalOfficerId() {
  return PORTAL_OFFICER_IDS[portalKey] || SAMPLE_CREDENTIALS.officerId;
}

function generateCaptcha() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789';
  let result = '';
  for (let i = 0; i < 6; i++) {
    result += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return result;
}

function PortalApp() {
  const [session, setSession] = useState(getSession());
  const [loginMode, setLoginMode] = useState('PAN');
  const [identity, setIdentity] = useState('');
  const [password, setPassword] = useState('');
  const [captchaText, setCaptchaText] = useState(generateCaptcha());
  const [captchaInput, setCaptchaInput] = useState('');
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(false);
  const [serviceValue, setServiceValue] = useState('');
  const [audit, setAudit] = useState([]);
  const [traceId, setTraceId] = useState('');
  const [traceData, setTraceData] = useState([]);
  const [entityState, setEntityState] = useState(null);
  const [requestHistory, setRequestHistory] = useState([]);
  const [statusMessage, setStatusMessage] = useState('');

  const refreshCaptcha = useCallback(() => {
    setCaptchaText(generateCaptcha());
    setCaptchaInput('');
  }, []);

  const captchaDisplay = useMemo(() => {
    return captchaText.split('').map((char, i) => ({
      char,
      rotation: Math.random() * 30 - 15,
      y: Math.random() * 10 - 5,
    }));
  }, [captchaText]);

  useEffect(() => {
    if (session) {
      loadDashboard();
    }
  }, [session]);

  useEffect(() => {
    const body = document.body;
    if (!session) {
      body.classList.add('login-mode');
    } else {
      body.classList.remove('login-mode');
    }
    return () => body.classList.remove('login-mode');
  }, [session]);

  function requireCaptcha() {
    if (portalKey === 'sws') {
      return true;
    }
    return loginMode === 'OFFICER' && portal.captchaForOfficer;
  }

  function handleLogin(event) {
    event.preventDefault();
    setMessage('Validating credentials...');
    const trimmedId = identity.trim();
    const trimmedPassword = password.trim();
    const isPan = loginMode === 'PAN';

    // ── Use per-portal officer ID, fall back to shared credential ──
    const portalOfficerId = getPortalOfficerId();

    const panValid     = trimmedId === SAMPLE_CREDENTIALS.PAN      && trimmedPassword === SAMPLE_CREDENTIALS.password;
    const officerValid = trimmedId === portalOfficerId              && trimmedPassword === SAMPLE_CREDENTIALS.officerPassword;

    if (!trimmedId || !trimmedPassword) {
      setMessage('Please enter both ID and password.');
      return;
    }

    if (isPan && !panValid) {
      setMessage('PAN login failed. Use the sample PAN credentials.');
      refreshCaptcha();
      return;
    }
    if (!isPan && !officerValid) {
      setMessage(`Officer login failed. Use ${portalOfficerId} and sample password.`);
      refreshCaptcha();
      return;
    }

    if (requireCaptcha()) {
      if (!validateCaptcha(captchaText, captchaInput.trim())) {
        setMessage('Captcha did not match. Please try again.');
        refreshCaptcha();
        return;
      }
    }

    const role = isPan ? 'PAN' : 'OFFICER';
    const sessionPayload = {
      portal: portalKey,
      portalLabel: portal.portalLabel,
      role,
      ubid: 'UBID-123',
      userId: trimmedId,
      loginMode,
      loginTime: new Date().toISOString(),
    };
    saveSession(sessionPayload);
    setSession(sessionPayload);
    setMessage(`Logged in as ${role}. Loading dashboard...`);
  }

  function handleLogout() {
    clearSession();
    setSession(null);
    setLoginMode('PAN');
    setIdentity('');
    setPassword('');
    refreshCaptcha();
    setAudit([]);
    setTraceData([]);
    setEntityState(null);
    setStatusMessage('You have been logged out.');
  }

  async function loadDashboard() {
    if (!session) return;
    setLoading(true);
    setStatusMessage('Refreshing portal data...');
    try {
      const [entityResponse, auditResponse] = await Promise.all([
        fetchEntity(session.ubid),
        fetchAudit(session.ubid),
      ]);
      setEntityState(entityResponse.systems || {});
      setAudit(auditResponse.audit || []);
      setRequestHistory(auditResponse.audit ? Array.from(new Set(auditResponse.audit.map((entry) => entry.request_id))).reverse() : []);
      setStatusMessage('Dashboard data refreshed.');
    } catch (error) {
      setStatusMessage(`Unable to refresh dashboard: ${error.message}`);
    } finally {
      setLoading(false);
    }
  }

  async function submitService() {
    if (!serviceValue.trim()) {
      setStatusMessage('Enter the requested value before submitting.');
      return;
    }
    setLoading(true);
    setStatusMessage('Submitting update request...');
    try {
      const response = await fetchUpdate({
        ubid: session.ubid,
        sourceSystem: portal.sourceSystem,
        changes: { [portal.fieldName]: serviceValue.trim() },
      });
      const requestId = response.requestId;
      setTraceId(requestId);
      setServiceValue('');
      await loadDashboard();
      setStatusMessage(`Your Request is received and your request id: ${requestId}`);
    } catch (error) {
      setStatusMessage(`Submit failed: ${error.message}`);
    } finally {
      setLoading(false);
    }
  }

  async function handleTraceLoad() {
    if (!traceId.trim()) {
      setStatusMessage('Enter a request ID to load a trace.');
      return;
    }
    setLoading(true);
    setStatusMessage('Loading request trace...');
    try {
      const response = await fetchTrace(traceId.trim());
      setTraceData(response.trace || []);
      setStatusMessage(response.trace?.length ? `Trace loaded for ${traceId}` : `No trace found for ${traceId}`);
    } catch (error) {
      setStatusMessage(`Unable to load trace: ${error.message}`);
    } finally {
      setLoading(false);
    }
  }

  async function handleRetry() {
    if (!traceId.trim()) {
      setStatusMessage('Enter a request ID to retry.');
      return;
    }

    const isProcessed = traceData.some(t => t.target_system === 'Interop' && ['skipped', 'applied', 'resolved'].includes(t.status));
    if (isProcessed) {
      setStatusMessage(`Request ${traceId} is already processed. Retry skipped.`);
      return;
    }

    setLoading(true);
    setStatusMessage('Retrying request...');
    try {
      await fetchRetry(traceId.trim());
      setStatusMessage(`Retry initiated for ${traceId}. New event added to trace.`);
      await loadDashboard();
      await handleTraceLoad();
    } catch (error) {
      setStatusMessage(`Retry failed: ${error.message}`);
    } finally {
      setLoading(false);
    }
  }

  async function handleReconcile() {
    setLoading(true);
    setStatusMessage('Running reconciliation...');
    try {
      const result = await fetchReconcile(session.ubid);
      setStatusMessage(`Reconciliation requested: ${result.requestId}`);
      await loadDashboard();
      setTraceId(result.requestId);
    } catch (error) {
      setStatusMessage(`Reconciliation failed: ${error.message}`);
    } finally {
      setLoading(false);
    }
  }

  async function handleApprove(entry) {
    setLoading(true);
    setStatusMessage(`Approving request ${entry.request_id}...`);
    try {
      await fetchApprove(entry.request_id);
      await fetchRetry(entry.request_id);
      setStatusMessage(`Request ${entry.request_id} has been approved.`);
      await loadDashboard();
    } catch (error) {
      setStatusMessage(`Approval failed: ${error.message}`);
    } finally {
      setLoading(false);
    }
  }

  async function handleReject(entry) {
    setLoading(true);
    setStatusMessage(`Rejecting request ${entry.request_id}...`);
    try {
      await fetchReject(entry.request_id);
      setStatusMessage(`Request ${entry.request_id} has been rejected.`);
      await loadDashboard();
    } catch (error) {
      setStatusMessage(`Rejection failed: ${error.message}`);
    } finally {
      setLoading(false);
    }
  }

  function renderLogin() {
    const showCaptcha = portalKey === 'sws' || (loginMode === 'OFFICER' && portal.captchaForOfficer);
    const simpleLogin = portalKey !== 'sws';

    function getLoginTitle() {
      if (portalKey === 'factory' || portalKey === 'factories') return 'Login for Factories';
      if (portalKey === 'shop') return 'Login for Shops & Commercial Establishments';
      return 'Login';
    }

    if (simpleLogin) {
      return (
        React.createElement('div', { className: 'simple-login-page' },
          React.createElement('style', null, `
            .simple-login-page {
              background-color: #e1f5fe;
              display: flex;
              flex-direction: column;
              margin: 0;
              width: 100%;
              min-height: 100vh;
              font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif;
            }
            .simple-login-page * { box-sizing: border-box; }
            .simple-portal-banner {
              width: 100%;
              height: 160px;
              object-fit: cover;
              object-position: center;
              display: block;
              margin: 0;
              padding: 0;
              border: none;
            }
            .login-form-wrapper {
              display: flex;
              justify-content: center;
              align-items: center;
              width: 100%;
              flex: 1;
            }
            .simple-login-card {
              background-color: #FFB834;
              width: 380px;
              padding: 25px 30px;
              border-radius: 16px;
              box-shadow: 0 4px 12px rgba(0, 0, 0, 0.1);
            }
            .simple-login-title {
              color: #9C381E;
              margin-top: 0;
              margin-bottom: 25px;
              font-size: 1.5rem;
              text-align: center;
              font-weight: bold;
            }
            .simple-login-methods {
              margin-bottom: 20px;
              display: flex;
              align-items: center;
              justify-content: space-between;
            }
            .simple-login-methods span {
              color: #2c3e50;
              font-size: 0.9rem;
              font-weight: 500;
              width: 30%;
            }
            .toggle-group {
              width: 65%;
              display: flex;
              gap: 2px;
              background: #FFF8E7;
              padding: 2px;
              border: 1px solid #8c5826;
              border-radius: 6px;
            }
            .toggle {
              flex: 1;
              padding: 5px;
              border: 1px solid transparent;
              border-radius: 4px;
              background: transparent;
              cursor: pointer;
              font-size: 0.8rem;
              font-weight: 500;
            }
            .toggle.active {
              background: linear-gradient(to bottom, #E29D52, #A05B20);
              color: #000;
              border-color: #8c5826;
            }
            .simple-login-form { display: flex; flex-direction: column; }
            .form-field-group {
              margin-bottom: 15px;
              display: flex;
              align-items: center;
              justify-content: space-between;
            }
            .label {
              color: #2c3e50;
              font-size: 0.9rem;
              font-weight: 500;
              width: 30%;
              margin: 0;
            }
            .simple-login-form input {
              width: 65%;
              padding: 8px 12px;
              border: 1px solid #ccc;
              border-radius: 6px;
              background-color: #FFF8E7;
              font-size: 0.9rem;
            }
            .simple-login-form input:focus {
              outline: none;
              border-color: #E29D52;
              box-shadow: 0 0 4px rgba(226, 157, 82, 0.5);
            }
            .captcha-row {
              margin-bottom: 15px;
              display: flex;
              align-items: center;
              justify-content: space-between;
              gap: 5px;
            }
            .captcha-box-visual {
              background: #FFF8E7;
              padding: 5px;
              border: 1px solid #ccc;
              border-radius: 6px;
              display: flex;
              align-items: center;
              justify-content: center;
              user-select: none;
              width: 100px;
              flex-shrink: 0;
            }
            .captcha-row input { width: auto !important; flex: 1; }
            .simple-login-actions {
              display: flex;
              justify-content: center;
              gap: 15px;
              margin-top: 25px;
            }
            .btn {
              width: 160px;
              height: 40px;
              border: 1px solid #8c5826;
              border-radius: 6px;
              font-size: 0.95rem;
              font-weight: 600;
              cursor: pointer;
              color: #000;
              background: linear-gradient(to bottom, #E29D52, #A05B20);
              text-shadow: 0 1px 0px rgba(255, 255, 255, 0.3);
            }
            .btn:hover { filter: brightness(0.95); }
            .btn:active { filter: brightness(0.85); }
            .login-status {
              text-align: center;
              margin-top: 15px;
              font-size: 0.85rem;
              color: #9C381E;
            }
            .created-by-footer {
              text-align: center;
              margin-top: 20px;
              padding-top: 15px;
              border-top: 1px solid rgba(156, 56, 30, 0.2);
            }
            .created-by-footer p {
              margin: 0;
              font-size: 0.8rem;
              color: #9C381E;
              font-weight: 500;
            }
          `),
          React.createElement('img', { src: '/assets/department-banner.jpg', alt: 'Portal Banner', className: 'simple-portal-banner' }),
          React.createElement('div', { className: 'login-form-wrapper' },
            React.createElement('div', { className: 'simple-login-card' },
            React.createElement('h2', { className: 'simple-login-title' }, getLoginTitle()),
            React.createElement('div', { className: 'simple-login-methods' },
              React.createElement('span', null, 'Login with:'),
              React.createElement('div', { className: 'toggle-group' },
                React.createElement('button', { type: 'button', className: loginMode === 'PAN' ? 'toggle active' : 'toggle', onClick: () => setLoginMode('PAN') }, 'PAN'),
                React.createElement('button', { type: 'button', className: loginMode === 'OFFICER' ? 'toggle active' : 'toggle', onClick: () => setLoginMode('OFFICER') }, 'Officer')
              )
            ),
            React.createElement('form', { onSubmit: handleLogin, className: 'simple-login-form' },
              React.createElement('div', { className: 'form-field-group' },
                React.createElement('label', { className: 'label' }, loginMode === 'PAN' ? 'PAN *' : 'Officer ID *'),
                React.createElement('input', {
                  value: identity,
                  onChange: (e) => setIdentity(e.target.value),
                  placeholder: loginMode === 'PAN' ? 'Enter PAN (e.g. AFQCN3500E)' : 'Enter Officer ID',
                  autoComplete: 'username',
                })
              ),
              React.createElement('div', { className: 'form-field-group' },
                React.createElement('label', { className: 'label' }, 'Password *'),
                React.createElement('input', {
                  type: 'password',
                  value: password,
                  onChange: (e) => setPassword(e.target.value),
                  placeholder: 'Enter password',
                  autoComplete: 'current-password',
                })
              ),
              showCaptcha && React.createElement('div', { className: 'captcha-row' },
                React.createElement('div', { className: 'captcha-box-visual' },
                  captchaDisplay.map((item, i) => React.createElement('span', {
                    key: i,
                    style: {
                      display: 'inline-block',
                      transform: `rotate(${item.rotation}deg) translateY(${item.y}px)`,
                      textDecoration: i % 2 === 0 ? 'line-through' : 'none',
                      fontWeight: 'bold',
                      fontSize: '1.2rem',
                      margin: '0 2px',
                      color: '#1f2937'
                    }
                  }, item.char))
                ),
                React.createElement('button', { type: 'button', style: { border: 'none', background: 'none', cursor: 'pointer', fontSize: '1.5rem', color: '#9C381E' }, onClick: refreshCaptcha }, '↻'),
                React.createElement('input', {
                  value: captchaInput,
                  onChange: (e) => setCaptchaInput(e.target.value),
                  placeholder: 'Captcha',
                })
              ),
              React.createElement('div', { className: 'simple-login-actions' },
                React.createElement('button', { type: 'submit', className: 'btn', disabled: loading }, 'Login'),
                React.createElement('button', {
                  type: 'button',
                  className: 'btn',
                  disabled: loading,
                  onClick: () => {
                    setIdentity('');
                    setPassword('');
                    refreshCaptcha();
                    setMessage('Form cleared.');
                  }
                }, 'Clear')
              ),
              React.createElement('p', { className: 'login-status' }, message)
            ),
            React.createElement('div', { className: 'created-by-footer' },
              React.createElement('p', null, 'Created by ResponCibleAI')
            )
          )
          )
        )
      );
    }

    // ── SWS login ────────────────────────────────────────────────────────────
    return (
      React.createElement('div', { className: 'login-page form-md-wap-pro' },
        React.createElement('div', { className: 'sws-header-container', style: { position: 'relative', zIndex: 3 } },
          React.createElement('img', { src: '/assets/header-image.jpg', alt: 'Portal Header', className: 'login-header-image' }),
          React.createElement('img', { src: '/assets/logo-header.svg', alt: 'Logo', className: 'header-logo' })
        ),
        React.createElement('style', null, `
          .sws-header-container {
            position: relative;
            width: 100%;
            height: 120px;
            display: flex;
            align-items: center;
            margin: 0;
            padding: 0;
          }
          .sws-header-container .login-header-image {
            position: absolute;
            top: 0;
            left: 0;
            right: 0;
            width: 100%;
            height: 100%;
            z-index: 1;
          }
          .header-logo {
            position: relative;
            z-index: 2;
            height: 60px;
            width: auto;
            margin-left: 20px;
            object-fit: contain;
          }
          .login-header-image {
            width: 100%;
            height: 100%;
            object-fit: cover;
            object-position: center;
            margin: 0;
            padding: 0;
            border: none;
          }
          .form-md-wap-pro {
            background-image: linear-gradient(rgb(244, 238, 238) 0%, rgb(252, 252, 252) 100%);
            position: relative;
            min-height: 100vh;
            overflow-x: hidden;
            display: flex;
            flex-direction: column;
          }
          .imageblock-wapper {
            position: absolute;
            top: 0; left: 0;
            width: 100%; height: 100%;
            background-size: cover;
            background-position: 100% 50%;
            background-repeat: repeat;
            z-index: 0;
            pointer-events: none;
          }
          .imageblock-wap { width: 100%; height: 100%; overflow: hidden; }
          .captcha-box-visual {
            background: #f3f4f6;
            padding: 8px 16px;
            border-radius: 6px;
            display: flex;
            align-items: center;
            justify-content: center;
            user-select: none;
            min-width: 120px;
          }
          .refresh-btn { font-size: 1.5rem; color: var(--primary); cursor: pointer; border: none; background: none; padding: 0 8px; }
          .captcha-row { display: flex; align-items: center; gap: 14px; }
          .login-layout {
            max-width: 1000px;
            margin: 0 auto;
            width: 100%;
            display: flex;
            align-items: center;
            flex: 1;
            gap: 40px;
          }
          .login-panel { flex: 1; position: relative; z-index: 2; }
          .rocket-container { flex: 1; background: transparent !important; display: flex; justify-content: center; align-items: center; }
          .illustration-container { position: relative; width: 100%; height: 500px; }
          .background-blob {
            position: absolute;
            top: 0; right: 0;
            width: 80%; height: 100%;
            background: radial-gradient(circle at 80% 50%, rgba(244,55,70,0.1) 0%, rgba(244,55,70,0.05) 70%, transparent 100%);
            border-radius: 50% 20% 20% 50%;
            z-index: 0;
          }
          .hanging-rocket {
            position: absolute;
            bottom: 80px;
            left: 50%;
            transform: translateX(-50%);
            z-index: 1;
          }
          .people-group {
            position: absolute;
            bottom: 20px;
            width: 100%;
            display: flex;
            justify-content: space-between;
            z-index: 1;
          }
          .person-left { margin-left: 20px; }
          .person-right { margin-right: 20px; }
        `),
        React.createElement('div', { className: 'imageblock-wapper', style: { backgroundImage: "url('/')" } },
          React.createElement('div', { className: 'imageblock-wap' },
            React.createElement('svg', { width: "644", height: "653", viewBox: "0 0 644 653", fill: "none", xmlns: "http://www.w3.org/2000/svg" },
              React.createElement('path', { d: "M385.617 185.245", fill: "url(#paint0_linear_650_950)" }),
              React.createElement('defs', null,
                React.createElement('linearGradient', { id: "paint0_linear_650_950", x1: "322", y1: "-1.53914e-05", x2: "569.181", y2: "545.8", gradientUnits: "userSpaceOnUse" },
                  React.createElement('stop', { stopColor: "#EFB1B1" }),
                  React.createElement('stop', { offset: "1", stopColor: "#FAFAFA" })
                )
              )
            )
          )
        ),
        React.createElement('div', { className: 'login-layout', style: { position: 'relative', zIndex: 1 } },
          React.createElement('div', { className: 'login-panel' },
            React.createElement('div', { className: 'login-intro' },
              React.createElement('h1', { style: { textAlign: 'center', fontSize: '1.875rem', fontWeight: 'bold' } }, 'Investor Sign In'),
              React.createElement('p', { className: 'login-subtitle', style: { textAlign: 'center', marginTop: '0.5rem', color: '#6b7280' } },
                "Please log in with your credentials to access your account and explore the opportunities within Karnataka's business ecosystem."
              ),
              React.createElement('p', { style: { textAlign: 'center', marginTop: '0.75rem', fontSize: '0.875rem', color: '#6b7280', fontWeight: '500' } }, 'Created by ResponCibleAI')
            ),
            React.createElement('div', { className: 'login-methods', style: { marginTop: '2rem', display: 'flex', alignItems: 'center', gap: '1rem' } },
              React.createElement('span', null, 'Login with:'),
              React.createElement('div', { className: 'toggle-group' },
                React.createElement('button', { type: 'button', className: loginMode === 'PAN' ? 'toggle active' : 'toggle', onClick: () => setLoginMode('PAN') }, 'PAN'),
                React.createElement('button', { type: 'button', className: loginMode === 'OFFICER' ? 'toggle active' : 'toggle', onClick: () => setLoginMode('OFFICER') }, 'Officer')
              )
            ),
            React.createElement('form', { onSubmit: handleLogin, className: 'login-form', style: { marginTop: '1.5rem' } },
              React.createElement('label', { className: 'label' }, loginMode === 'PAN' ? 'User ID (PAN) *' : 'Officer ID *'),
              React.createElement('input', {
                value: identity,
                onChange: (e) => setIdentity(e.target.value),
                placeholder: loginMode === 'PAN' ? 'Enter your PAN (e.g. AFQCN3500E)' : 'Enter your Officer ID',
                autoComplete: 'username',
                style: { height: '2.75rem' }
              }),
              React.createElement('label', { className: 'label', style: { marginTop: '1.25rem' } }, 'Password *'),
              React.createElement('input', {
                type: 'password',
                value: password,
                onChange: (e) => setPassword(e.target.value),
                placeholder: 'Enter your password',
                autoComplete: 'current-password',
                style: { height: '2.75rem' }
              }),
              showCaptcha && React.createElement('div', { className: 'captcha-row' },
                React.createElement('div', { className: 'captcha-box-visual' },
                  captchaDisplay.map((item, i) => React.createElement('span', {
                    key: i,
                    style: {
                      display: 'inline-block',
                      transform: `rotate(${item.rotation}deg) translateY(${item.y}px)`,
                      textDecoration: i % 2 === 0 ? 'line-through' : 'none',
                      fontWeight: 'bold',
                      fontSize: '1.2rem',
                      margin: '0 2px',
                      color: '#1f2937'
                    }
                  }, item.char))
                ),
                React.createElement('button', { type: 'button', className: 'refresh-btn', onClick: refreshCaptcha }, '↻'),
                React.createElement('input', {
                  value: captchaInput,
                  onChange: (e) => setCaptchaInput(e.target.value),
                  placeholder: 'Enter captcha',
                  style: { flex: 1, height: '2.75rem' }
                })
              ),
              React.createElement('div', { className: 'login-actions', style: { marginTop: '2rem', display: 'flex', justifyContent: 'center' } },
                React.createElement('button', { type: 'submit', className: 'button-large button-primary', disabled: loading, style: { width: '160px', height: '40px', borderRadius: '9999px' } }, 'Sign In')
              ),
              React.createElement('p', { className: 'login-note', style: { textAlign: 'center', marginTop: '2rem', fontSize: '0.875rem' } },
                'If you are a first-time user, you can easily create an Investor Account to get started ',
                React.createElement('a', { href: '#', onClick: (e) => e.preventDefault(), style: { color: 'var(--primary)', fontWeight: 500 } }, 'Create an Account')
              ),
              React.createElement('p', { className: 'login-status' }, message)
            )
          ),
          React.createElement('div', { className: 'rocket-container bg-primary-light' },
            React.createElement('div', { className: 'illustration-container' },
              React.createElement('div', { className: 'background-blob' }),
              React.createElement('svg', { width: "170", height: "412", viewBox: "0 0 170 412", className: "hanging-rocket rocket-animation", fill: "none", xmlns: "http://www.w3.org/2000/svg" },
                React.createElement('path', { d: "M84.5622 302.195C82.3172 302.214 80.2868 303.56 79.3693 305.608L74.6449 316.275L77.749 315.807C78.7836 315.651 79.4279 316.879 78.7055 317.64C74.235 322.281 64.5129 333.202 60.179 344.513L70.6819 341.782C70.6819 341.782 55.8645 378.581 78.647 392.622C94.3038 402.275 89.2085 411.889 89.2085 411.889C89.2085 411.889 109.941 397.634 101.644 375.519C101.644 375.519 107.872 373.374 114.841 381.428C114.841 381.428 118.414 368.128 103.948 354.341L117.848 355.472C102.366 348.881 93.5815 332.207 90.3213 307.187C89.9308 304.321 87.471 302.175 84.5622 302.195Z", fill: "#F43746" }),
                React.createElement('path', { d: "M84.4255 316.353C83.0589 316.372 81.8095 317.191 81.2629 318.439L78.3736 324.972L80.2673 324.68C80.892 324.582 81.2824 325.343 80.8529 325.791C78.1198 328.619 72.1655 335.308 69.53 342.211L75.9528 340.534C75.9528 340.534 66.8945 363.019 80.8139 371.619C90.3797 377.528 87.2757 383.398 87.2757 383.398C87.2757 383.398 99.9456 374.681 94.8699 361.166C94.8699 361.166 98.6767 359.86 102.933 364.774C102.933 364.774 105.119 356.642 96.2755 348.218L104.768 348.9C95.2994 344.863 89.9307 334.684 87.9395 319.395C87.7052 317.659 86.202 316.333 84.4255 316.353Z", fill: "#ED2737" }),
                React.createElement('path', { d: "M68.5344 265.942L60.1399 269.16L32.4964 279.71C25.3318 282.44 19.5141 287.881 16.332 294.863L3.48639 322.925L0.0309702 263.349C-0.32043 257.167 2.33459 251.18 7.1761 247.299L50.9449 212.1L68.5344 265.942Z", fill: "#D73F4B" }),
                React.createElement('path', { d: "M60.1203 269.16L32.4768 279.71C25.3122 282.44 19.4945 287.881 16.3124 294.863L3.4668 322.925L11.959 285.19C13.345 279.028 17.5814 273.899 23.3599 271.383L57.6019 256.387L60.1203 269.16Z", fill: "#B52A35" }),
                React.createElement('path', { d: "M101.254 265.942L109.648 269.16L137.292 279.71C144.456 282.44 150.274 287.881 153.456 294.863L166.302 322.925L169.757 263.349C170.109 257.167 167.453 251.18 162.612 247.299L118.843 212.1L101.254 265.942Z", fill: "#D73F4B" }),
                React.createElement('path', { d: "M109.648 269.16L137.292 279.71C144.456 282.44 150.274 287.881 153.456 294.863L166.302 322.925L157.81 285.19C156.423 279.028 152.187 273.899 146.409 271.383L112.167 256.387L109.648 269.16Z", fill: "#B52A35" }),
                React.createElement('path', { d: "M106.173 287.764H63.6149L60.2766 269.511H109.512L106.173 287.764Z", fill: "#434141" }),
                React.createElement('path', { d: "M142.817 84.9912C146.701 145.172 135.886 207.829 113.494 272.398H56.2941C33.8825 207.81 23.0672 145.172 26.9717 84.9912", fill: "#EDEDED" }),
                React.createElement('path', { d: "M66.0942 272.398H56.2941C33.8825 207.81 23.0672 145.172 26.9521 84.9912H36.7523C32.8674 145.172 43.6827 207.81 66.0942 272.398Z", fill: "#E0E0E0" }),
                React.createElement('path', { d: "M142.817 84.991C104.202 96.9062 65.5866 96.9062 26.9717 84.991C29.1191 51.8195 47.1967 21.5537 75.8553 2.67654C81.2825 -0.892179 88.4862 -0.892179 93.9134 2.67654C122.591 21.5537 140.669 51.8 142.817 84.991Z", fill: "#D73F4B" }),
                React.createElement('path', { d: "M130.381 68.6881C129.034 68.6881 127.804 67.7521 127.511 66.3675C120.522 33.976 98.345 21.0273 98.1302 20.8908C96.7246 20.0912 96.2365 18.2971 97.0369 16.893C97.8374 15.4889 99.6334 15.0014 101.039 15.8009C102.035 16.3665 125.715 30.2123 133.251 65.1389C133.583 66.7185 132.587 68.2786 131.006 68.6296C130.791 68.6686 130.596 68.6881 130.381 68.6881Z", fill: "#E0E0E0" }),
                React.createElement('path', { d: "M84.8941 216.644L77.7099 229.085C74.2155 235.131 72.5756 242.054 73.0051 249.016L76.1482 301.025C76.4019 305.374 77.5733 309.606 79.5645 313.486L84.8941 323.803", fill: "#D73F4B" }),
                React.createElement('path', { d: "M84.894 216.644L92.0782 229.085C95.5727 235.131 97.193 242.054 96.7831 249.016L93.64 301.025C93.3862 305.374 92.2149 309.606 90.2236 313.486L84.894 323.803", fill: "#B52A35" }),
                React.createElement('path', { d: "M116.733 148.202C119.587 130.639 107.647 114.091 90.0658 111.241C72.4843 108.39 55.9184 120.317 53.0648 137.879C50.2112 155.442 62.1506 171.99 79.7321 174.84C97.3136 177.691 113.88 165.764 116.733 148.202Z", fill: "#434141" }),
                React.createElement('path', { d: "M84.8941 168.748C99.1046 168.748 110.624 157.241 110.624 143.046C110.624 128.851 99.1046 117.343 84.8941 117.343C70.6837 117.343 59.1638 128.851 59.1638 143.046C59.1638 157.241 70.6837 168.748 84.8941 168.748Z", fill: "#D73F4B" })
              ),
              React.createElement('div', { className: 'people-group' },
                React.createElement('div', { className: 'person-left' }, React.createElement('svg', { width: "150", height: "150", viewBox: "0 0 150 150" })),
                React.createElement('div', { className: 'person-right' }, React.createElement('svg', { width: "150", height: "150", viewBox: "0 0 150 150" }))
              )
            )
          )
        )
      )
    );
  }

  function renderApprovalPanel() {
    if (session.role !== 'OFFICER' || !portal.showOfficerApproval) {
      return null;
    }

    const receivedAtInterop = new Map();
    audit.forEach((entry) => {
      if (entry.status === 'received' && entry.target_system === 'Interop') {
        receivedAtInterop.set(entry.request_id, entry);
      }
    });

    const hasDecision = new Set();
    audit.forEach((entry) => {
      if (['approved', 'rejected'].includes(entry.status)) {
        hasDecision.add(entry.request_id);
      }
    });

    const pending = Array.from(receivedAtInterop.values()).filter(
      (entry) => !hasDecision.has(entry.request_id) && entry.source_system === portal.sourceSystem
    );

    return (
      React.createElement('section', { className: 'section' },
        React.createElement('h2', null, 'Officer approval queue'),
        pending.length === 0
          ? React.createElement('p', null, 'No pending service submissions requiring approval.')
          : React.createElement('div', { className: 'table-card' },
              React.createElement('table', null,
                React.createElement('thead', null,
                  React.createElement('tr', null,
                    React.createElement('th', null, 'Request ID'),
                    React.createElement('th', null, 'Source System'),
                    React.createElement('th', null, 'Requested change'),
                    React.createElement('th', null, 'Action')
                  )
                ),
                React.createElement('tbody', null,
                  pending.map((entry) => (
                    React.createElement('tr', { key: `${entry.request_id}-${entry.event_id}` },
                      React.createElement('td', null, entry.request_id),
                      React.createElement('td', null, normalizeSourceLabel(entry.source_system)),
                      React.createElement('td', null, Object.entries(entry.changes || {}).map(([k, v]) => `${k}: ${v}`).join(', ')),
                      React.createElement('td', null,
                        React.createElement('button', { type: 'button', onClick: () => handleApprove(entry), className: 'button-large', disabled: loading }, 'Approve'),
                        React.createElement('button', { type: 'button', className: 'button-secondary', onClick: () => handleReject(entry), disabled: loading }, 'Reject')
                      )
                    )
                  ))
                )
              )
            )
      )
    );
  }

  function renderOfficerDashboard() {
    return (
      React.createElement('div', null,
        React.createElement('style', null, `
          .status-badge.status-pending_approval {
            background-color: #fef3c7 !important;
            color: #92400e !important;
            border: 1px solid #fcd34d;
          }
          .status-badge.status-approved {
            background-color: #dcfce7 !important;
            color: #166534 !important;
            border: 1px solid #86efac;
          }
          .highlight-row {
            background-color: #f0fdf4;
            border-left: 4px solid #22c55e;
          }
          button, .button-large, .button-secondary {
            width: 160px !important;
            height: 40px !important;
            padding: 0 10px !important;
            font-size: 0.9rem !important;
            white-space: nowrap;
          }
        `),
        React.createElement('header', null,
          React.createElement('div', null,
            React.createElement('h1', null, `${portal.portalLabel} — Officer Queue`),
            React.createElement('p', null, `Officer access for UBID: ${session.ubid}`)
          ),
          React.createElement('div', { className: 'status' },
            React.createElement('span', { className: 'chip' }, session.userId),
            React.createElement('span', { className: 'chip' }, loading ? 'Refreshing…' : 'Ready')
          )
        ),
        React.createElement('div', { className: 'section menu-panel' },
          React.createElement('button', { onClick: handleLogout, className: 'button-secondary', disabled: loading }, 'Log out'),
          React.createElement('button', { onClick: loadDashboard, className: 'button-large', disabled: loading }, 'Refresh queue')
        ),

        renderApprovalPanel(),

        React.createElement('section', { className: 'section table-card' },
          React.createElement('h2', null, 'Audit log'),
          React.createElement('table', null,
            React.createElement('thead', null,
              React.createElement('tr', null,
                React.createElement('th', null, 'Time'),
                React.createElement('th', null, 'Request'),
                React.createElement('th', null, 'Source'),
                React.createElement('th', null, 'Changes'),
                React.createElement('th', null, 'Conflict'),
                React.createElement('th', null, 'Status')
              )
            ),
            React.createElement('tbody', null,
              audit.length === 0
                ? React.createElement('tr', null, React.createElement('td', { colSpan: 6, style: { textAlign: 'center' } }, 'No audit logs found for this portal.'))
                : audit.slice().reverse().filter(entry => entry.source_system === portal.sourceSystem).map((entry) => {
                    const status = statusLabel(entry.status);
                    return React.createElement('tr', { key: `${entry.request_id}-${entry.event_id}` },
                      React.createElement('td', null, formatTimestamp(entry.timestamp)),
                      React.createElement('td', null, entry.request_id),
                      React.createElement('td', null, normalizeSourceLabel(entry.source_system)),
                      React.createElement('td', null, Object.entries(entry.changes || {}).map(([k, v]) => `${k}: ${v}`).join(', ') || 'Not Required'),
                      React.createElement('td', null, entry.conflict ? 'Yes' : 'No'),
                      React.createElement('td', null, React.createElement('span', { className: `status-badge ${status.className}` }, status.label))
                    );
                  })
            )
          )
        ),

        React.createElement('section', { className: 'section' },
          React.createElement('p', { className: 'note' }, 'Officer view only shows pending service requests. Service submission, audit trail, and tracing panels are hidden for officer mode.')
        ),
        React.createElement('section', { className: 'section' },
          React.createElement('h2', null, 'Latest status'),
          React.createElement('p', null, statusMessage)
        )
      )
    );
  }

  function renderDashboard() {
    if (session.role === 'OFFICER' && portal.showOfficerApproval) {
      return renderOfficerDashboard();
    }

    const records = entityState || {};
    const currentRecord = records[portal.sourceSystem] || null;

    return (
      React.createElement('div', null,
        React.createElement('style', null, `
          .status-badge.status-skipped {
            background-color: #e5e7eb !important;
            color: #374151 !important;
            border: 1px solid #d1d5db;
          }
          .status-badge.status-pending_approval {
            background-color: #fef3c7 !important;
            color: #92400e !important;
            border: 1px solid #fcd34d;
          }
          .status-badge.status-approved {
            background-color: #dcfce7 !important;
            color: #166534 !important;
            border: 1px solid #86efac;
          }
          button, .button-large, .button-secondary {
            width: 160px !important;
            height: 40px !important;
            padding: 0 10px !important;
            font-size: 0.9rem !important;
            white-space: nowrap;
          }
        `),
        React.createElement('header', null,
          React.createElement('div', null,
            React.createElement('h1', null, portal.portalLabel),
            React.createElement('p', null, `Logged in as ${session.role}. UBID: ${session.ubid}`)
          ),
          React.createElement('div', { className: 'status' },
            React.createElement('span', { className: 'chip' }, session.userId),
            React.createElement('span', { className: 'chip' }, loading ? 'Refreshing…' : 'Ready')
          )
        ),
        React.createElement('div', { className: 'section menu-panel' },
          React.createElement('button', { onClick: handleLogout, className: 'button-secondary', disabled: loading }, 'Log out'),
          React.createElement('button', { onClick: loadDashboard, className: 'button-large', disabled: loading }, 'Refresh State'),
          React.createElement('button', { onClick: handleReconcile, className: 'button-large', disabled: loading }, 'Run Reconciliation Engine')
        ),

        React.createElement('section', { className: 'section dashboard-grid' },
          React.createElement('div', { className: 'card' },
            React.createElement('h2', null, 'Service request'),
            React.createElement('label', { className: 'label' }, 'Service'),
            React.createElement('select', { className: 'select-inline', value: portal.sourceSystem, disabled: true },
              React.createElement('option', { value: portal.sourceSystem }, portal.serviceLabel)
            ),
            portal.fieldLabel && React.createElement('label', { className: 'label' }, portal.fieldLabel),
            React.createElement('input', {
              value: serviceValue,
              onChange: (e) => setServiceValue(e.target.value),
              placeholder: portal.fieldPlaceholder,
            }),
            React.createElement('div', { className: 'refresh-bar', style: { marginTop: '18px' } },
              React.createElement('button', { type: 'button', className: 'button-large', onClick: submitService, disabled: loading }, 'Submit Request')
            ),
            statusMessage.includes('Your Request is received') && React.createElement('p', { style: { marginTop: '10px', color: '#059669', fontWeight: 'bold', fontSize: '0.9rem' } }, statusMessage),
            !portal.showOfficerApproval && React.createElement('p', { className: 'note' }, 'Your request is routed through the portal to the shared backend.')
          ),

          React.createElement('div', { className: 'card' },
            React.createElement('h2', null, 'Current entity state'),
            currentRecord ? React.createElement('div', null,
              React.createElement('p', null, React.createElement('strong', null, 'Address:'), ' ', formatValue(currentRecord.address)),
              React.createElement('p', null, React.createElement('strong', null, 'Authorised signatory:'), ' ', formatValue(currentRecord.authorised_signatory)),
              React.createElement('p', null, React.createElement('strong', null, 'Version:'), ' ', currentRecord.version),
              React.createElement('p', null, React.createElement('strong', null, 'Last updated:'), ' ', formatTimestamp(currentRecord.last_updated))
            ) : React.createElement('p', null, 'Loading current state for this portal...')
          )
        ),

        renderApprovalPanel(),

        React.createElement('section', { className: 'section grid grid-2' },
          React.createElement('div', { className: 'card' },
            React.createElement('h2', null, 'Request tracing panel'),
            React.createElement('label', { className: 'label' }, 'Request ID'),
            React.createElement('input', { value: traceId, onChange: (e) => setTraceId(e.target.value), placeholder: 'Enter request ID' }),
            React.createElement('div', { className: 'refresh-bar' },
              React.createElement('button', { type: 'button', onClick: handleTraceLoad, className: 'button-large', disabled: loading }, 'Show status'),
              React.createElement('button', {
                type: 'button',
                className: 'button-secondary',
                onClick: handleRetry,
                disabled: loading || traceData.some(t => ['applied', 'resolved'].includes(t.status))
              }, 'Retry Request')
            ),
            React.createElement('div', { className: 'note' }, 'Trace lifecycle should show RECEIVED → APPLIED → CONFLICT → RESOLVED.')
          ),
          React.createElement('div', { className: 'card' },
            React.createElement('h2', null, 'Latest status'),
            React.createElement('p', null, statusMessage),
            React.createElement('p', { className: 'note' }, 'You can refresh the page or click Refresh State to reload audit and entity state.')
          )
        ),

        React.createElement('section', { className: 'section trace-lifecycle' },
          React.createElement('h2', null, 'Request trace output'),
          traceData.length === 0
            ? React.createElement('p', null, 'Select a request ID and load a trace to inspect the full lifecycle here.')
            : traceData.map((entry, index) => {
                const traceClass = entry.conflict ? 'trace-entry conflict' : 'trace-entry';
                return React.createElement('div', { key: `${entry.event_id}-${index}`, className: traceClass },
                  React.createElement('strong', null, `${entry.status?.toUpperCase() || 'UNKNOWN'}: ${normalizeSourceLabel(entry.source_system)} → ${entry.target_system}`),
                  React.createElement('p', null, `Time: ${formatTimestamp(entry.timestamp)}`),
                  React.createElement('p', null, `Conflict: ${entry.conflict ? 'Yes' : 'No'}`),
                  React.createElement('p', null, `Reason: ${formatValue(entry.reason)}`),
                  React.createElement('p', null, `Resolution: ${formatValue(entry.resolution)}`),
                  React.createElement('p', null, `Changes: ${Object.entries(entry.changes || {}).map(([k, v]) => `${k}: ${v}`).join(', ') || 'Not Required'}`)
                );
              })
        )
      )
    );
  }

  return session ? renderDashboard() : renderLogin();
}

ReactDOM.createRoot(document.getElementById('root')).render(React.createElement(PortalApp));