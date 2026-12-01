
(() => {
  const baseUrl = (
    window.SKILLBRIDGE_API_BASE_URL ||
'https://skillbridge-backend-1b07.onrender.com'
  ).replace(/\/+$/, '');

  const apiLabel = baseUrl;

  const readSession = () => {
    let activeSession = null;

    for (const storage of [sessionStorage, localStorage]) {
      try {
        const session = JSON.parse(
          storage.getItem('skillbridge_session') || 'null'
        );

        if (session?.token && !activeSession) {
          activeSession = session;
        } else if (session) {
          storage.removeItem('skillbridge_session');
        }
      } catch {
        storage.removeItem('skillbridge_session');
      }
    }

    return activeSession;
  };

  const setSession = (user, token, remember = false) => {
    const previousSession = readSession();
    let previousUser = previousSession?.user;

    if (!previousUser) {
      try {
        previousUser = JSON.parse(
          localStorage.getItem('skillbridge_user') || 'null'
        );
      } catch {
        previousUser = null;
      }
    }

    const sameAccount = previousUser && (
      (user?.id && previousUser.id && user.id === previousUser.id) ||
      (
        user?.email &&
        previousUser.email &&
        user.email.toLowerCase() === previousUser.email.toLowerCase()
      )
    );

    if (!sameAccount) {
      [
        'skillbridge_user',
        'skillbridge_survey',
        'skillbridgeUploadedCvId',
        'skillbridgeUploadedCvName',
        'skillbridgeSkillGapId',
        'skillbridgeSelectedCareer',
        'skillbridgeRoadmapActivated',
        'skillbridgeRoadmapTasks',
        'skillbridgeGapPriorities',
        'skillbridgeSavedRoles',
        'skillbridgeCompletedResources',
        'skillbridgePortfolioConnected',
        'skillbridge_candidate_active',
        'skillbridgeDashboardStudyRoom',
        'skillbridgeGapStudyCircle',
        'skillbridgeStudyCircleJoined',
        'skillbridgeDiagnosticScore',
        'skillbridge_capstone',
        'skillbridgeAccountAnalysis',
        'skillbridgeDash1SavedRoles',
        'skillbridgeDash1CapstoneTasks',
      ].forEach((key) => localStorage.removeItem(key));

      for (const key of Object.keys(localStorage)) {
        if (
          key.startsWith('skillbridgeProfileSetting_') ||
          key.startsWith('skillbridge_')
        ) {
          localStorage.removeItem(key);
        }
      }
    }

    const storage = remember ? localStorage : sessionStorage;
    const otherStorage = remember ? sessionStorage : localStorage;

    otherStorage.removeItem('skillbridge_session');

    storage.setItem(
      'skillbridge_session',
      JSON.stringify({ user, token })
    );

    if (user?.fullName) {
      localStorage.setItem(
        'skillbridge_user',
        JSON.stringify({
          name: user.fullName,
          email: user.email,
          id: user.id,
        })
      );
    }
  };

  const clearSession = () => {
    localStorage.removeItem('skillbridge_session');
    sessionStorage.removeItem('skillbridge_session');
  };

  const setLoading = (element, label) => {
    if (!element) return () => {};

    const originalContent = element.innerHTML;
    const wasDisabled = 'disabled' in element
      ? element.disabled
      : null;

    const previousBusy = element.getAttribute('aria-busy');
    const hadPointerEventsNone = element.classList.contains(
      'pointer-events-none'
    );

    const spinner = document.createElement('span');
    spinner.className =
      'h-4 w-4 animate-spin rounded-full border-2 border-current border-r-transparent';
    spinner.setAttribute('aria-hidden', 'true');

    const message = document.createElement('span');
    message.textContent = label;

    element.replaceChildren(spinner, message);
    element.setAttribute('aria-busy', 'true');

    if (wasDisabled !== null) {
      element.disabled = true;
    } else {
      element.classList.add('pointer-events-none');
    }

    return () => {
      element.innerHTML = originalContent;

      if (wasDisabled !== null) {
        element.disabled = wasDisabled;
      }

      if (previousBusy === null) {
        element.removeAttribute('aria-busy');
      } else {
        element.setAttribute('aria-busy', previousBusy);
      }

      if (wasDisabled === null) {
        element.classList.toggle(
          'pointer-events-none',
          hadPointerEventsNone
        );
      }
    };
  };

  const parseResponse = (responseText) => {
    if (!responseText) return null;

    try {
      return JSON.parse(responseText);
    } catch {
      return { message: responseText };
    }
  };

  const handleResponse = (status, responseText, auth) => {
    const payload = parseResponse(responseText);

    if (status < 200 || status >= 300) {
      const message =
        payload?.message ||
        payload?.error ||
        `The API request failed with status ${status}.`;

      if (status === 401 && auth) {
        clearSession();
      }

      const error = new Error(
        status >= 500
          ? `${message} (HTTP ${status})`
          : message
      );

      error.status = status;
      throw error;
    }

    return payload;
  };

  // Preserve the original browser error for easier debugging.
  const networkError = (cause) => {
    const error = new Error(
      `Could not complete the request to SkillBridge API at ${apiLabel}. ` +
      `Browser detail: ${cause?.name || 'Unknown error'}: ` +
      `${cause?.message || 'No additional details available.'}`
    );

    error.code = 'NETWORK_ERROR';
    error.cause = cause;

    return error;
  };

  const request = async (path, options = {}) => {
    const {
      auth = true,
      body,
      headers = {},
      onUploadProgress,
      ...requestOptions
    } = options;

    const requestHeaders = new Headers(headers);
    const session = readSession();
    const token = auth ? session?.token : null;

    if (auth && !token) {
      const error = new Error(
        'Please sign in to access this page. Your request was not sent to the API.'
      );

      error.code = 'AUTH_REQUIRED';
      throw error;
    }

    if (token) {
      requestHeaders.set('Authorization', `Bearer ${token}`);
    }

    let requestBody = body;

    if (body !== undefined && !(body instanceof FormData)) {
      requestHeaders.set('Content-Type', 'application/json');
      requestBody = JSON.stringify(body);
    }

    if (typeof onUploadProgress === 'function') {
      return new Promise((resolve, reject) => {
        const xhr = new XMLHttpRequest();

        xhr.open(
          requestOptions.method || 'GET',
          `${baseUrl}${path}`,
          true
        );

        xhr.timeout = 55_000;

        requestHeaders.forEach((value, name) => {
          xhr.setRequestHeader(name, value);
        });

        xhr.upload.addEventListener('progress', (event) => {
          if (event.lengthComputable) {
            onUploadProgress({
              loaded: event.loaded,
              total: event.total,
              percent: Math.round(
                (event.loaded / event.total) * 100
              ),
            });
          }
        });

        xhr.addEventListener('load', () => {
          try {
            resolve(
              handleResponse(
                xhr.status,
                xhr.responseText,
                auth
              )
            );
          } catch (error) {
            reject(error);
          }
        });

        xhr.addEventListener('error', () => {
          reject(networkError());
        });

        xhr.addEventListener('timeout', () => {
          reject(
            new Error(
              `The SkillBridge API request timed out at ${apiLabel}.`
            )
          );
        });

        xhr.send(requestBody ?? null);
      });
    }

    let response;
    let responseText;

    const controller = new AbortController();

    const timeout = setTimeout(
      () => controller.abort(),
      55_000
    );

    try {
      response = await fetch(`${baseUrl}${path}`, {
        ...requestOptions,
        headers: requestHeaders,
        body: requestBody,
        signal: controller.signal,
      });

      responseText = await response.text();

    } catch (error) {
      if (error.name === 'AbortError') {
        throw new Error(
          `The SkillBridge API request timed out at ${apiLabel}.`
        );
      }

      throw networkError(error);

    } finally {
      clearTimeout(timeout);
    }

    return handleResponse(
      response.status,
      responseText,
      auth
    );
  };

  const showStatus = (anchor, message, isError = false) => {
    const target = typeof anchor === 'string'
      ? document.getElementById(anchor)
      : anchor;

    if (!target) return;

    let status = target.parentElement?.querySelector(
      '[data-api-status]'
    );

    if (!status) {
      status = document.createElement('p');
      status.dataset.apiStatus = '';
      status.className = 'mt-3 text-sm';
      status.setAttribute('role', isError ? 'alert' : 'status');

      target.insertAdjacentElement('afterend', status);
    }

    status.classList.toggle('text-red-700', isError);
    status.classList.toggle('text-[#625B6D]', !isError);

    status.setAttribute(
      'role',
      isError ? 'alert' : 'status'
    );

    status.textContent = message;
  };

  // Refresh related account data after CV analysis.
  const refreshAnalysisArtifacts = async ({
    skillGapId,
    careerGoal,
    includeRoadmap = false,
  } = {}) => {
    const jobs = [];

    if (careerGoal) {
      jobs.push([
        'profile',
        request('/api/v1/profiles/me', {
          method: 'PUT',
          body: { careerGoal },
        }),
      ]);
    }

    jobs.push([
      'matches',
      request('/api/v1/matching/generate', {
        method: 'POST',
      }),
    ]);

    if (includeRoadmap && skillGapId) {
      jobs.push([
        'roadmap',
        request('/api/v1/roadmaps/generate', {
          method: 'POST',
          body: { skillGapId },
        }),
      ]);
    }

    const results = await Promise.allSettled(
      jobs.map(([, promise]) => promise)
    );

    return results.map((result, index) => ({
      name: jobs[index][0],
      ok: result.status === 'fulfilled',
      ...(result.status === 'fulfilled'
        ? { data: result.value }
        : { error: result.reason }),
    }));
  };

  // The answers that drive CV analysis and roadmaps. The account profile is
  // the source of truth because it works on any device; the browser copy of
  // the survey only fills in what the account does not have.
  const CAREER_STAGES = ['Student', 'Entry', 'Mid', 'Senior', 'Pivot'];
  const PRIMARY_GOALS = ['CV Review', 'Gap Analysis', 'Roadmap'];
  const SURVEY_STAGE_MAP = {
    'final-year': 'Student',
    graduate: 'Entry',
    entry: 'Entry',
    mid: 'Mid',
    senior: 'Senior',
    'career-pivot': 'Pivot',
  };

  const getSurveyProfile = async () => {
    let local = {};
    let selectedCareer = '';

    try {
      local = JSON.parse(localStorage.getItem('skillbridge_survey') || '{}').data || {};
      selectedCareer = localStorage.getItem('skillbridgeSelectedCareer') || '';
    } catch {
      local = {};
    }

    let remote = {};
    let accountLoaded = false;

    try {
      const account = await request('/api/v1/profiles/me', { method: 'GET' });
      remote = (account?.data ?? account)?.profile || {};
      accountLoaded = true;
    } catch {
      // The browser copy is used when the account cannot be read.
    }

    const text = (value) => (typeof value === 'string' ? value.trim() : '');

    const localStage = Object.prototype.hasOwnProperty.call(SURVEY_STAGE_MAP, local.availability)
      ? SURVEY_STAGE_MAP[local.availability]
      : '';

    const pickGoal = (value) => (PRIMARY_GOALS.includes(value) ? value : '');

    return {
      targetRole:
        text(remote.careerGoal) ||
        text(remote.targetJobTitle) ||
        text(selectedCareer) ||
        text(local.targetJobTitle),
      industryFocus: text(remote.industryFocus) || text(local.industryFocus),
      // Where the person lives or wants to work (profile first, survey copy second).
      location: text(remote.location) || text(local.location),
      careerStage: CAREER_STAGES.includes(remote.careerStage) ? remote.careerStage : localStage,
      primaryGoal: pickGoal(remote.primaryGoal) || pickGoal(local.primaryGoal),
      accountLoaded,
    };
  };

  // Currencies offered for the salary range. Amounts are monthly gross.
  // NGN is the default, so existing users see no change. Slider limits
  // are plain choices for the survey, not market statistics.
  const CURRENCIES = {
    NGN: { symbol: '₦', label: 'NGN – Nigerian naira', min: 125000, max: 425000, step: 5000, gap: 10000, low: 200000, high: 350000 },
    GHS: { symbol: 'GH₵', label: 'GHS – Ghanaian cedi', min: 1000, max: 15000, step: 100, gap: 500, low: 3000, high: 6000 },
    KES: { symbol: 'KSh ', label: 'KES – Kenyan shilling', min: 20000, max: 300000, step: 2500, gap: 10000, low: 60000, high: 120000 },
    ZAR: { symbol: 'R', label: 'ZAR – South African rand', min: 5000, max: 60000, step: 500, gap: 2000, low: 15000, high: 30000 },
    XAF: { symbol: 'FCFA ', label: 'XAF – Central African CFA franc', min: 100000, max: 1500000, step: 10000, gap: 50000, low: 250000, high: 500000 },
    XOF: { symbol: 'CFA ', label: 'XOF – West African CFA franc', min: 100000, max: 1500000, step: 10000, gap: 50000, low: 250000, high: 500000 },
    USD: { symbol: '$', label: 'USD – US dollar', min: 300, max: 6000, step: 50, gap: 100, low: 1000, high: 2500 },
    GBP: { symbol: '£', label: 'GBP – British pound', min: 500, max: 5000, step: 50, gap: 100, low: 1500, high: 3000 },
    EUR: { symbol: '€', label: 'EUR – Euro', min: 500, max: 6000, step: 50, gap: 100, low: 1500, high: 3000 },
  };

  // Unknown or missing codes fall back to NGN.
  const currencyOf = (code) => (Object.prototype.hasOwnProperty.call(CURRENCIES, code) ? code : 'NGN');

  const formatMoney = (amount, code, { compact = false } = {}) => {
    const currency = CURRENCIES[currencyOf(code)];
    const value = Number(amount);
    if (!Number.isFinite(value)) return '';
    const text = compact && value >= 10000
      ? `${Math.round(value / 1000)}k`
      : value.toLocaleString('en-US');
    return `${currency.symbol}${text}`;
  };

  const setAnalysisContext = ({
    skillGapId,
    careerGoal,
  } = {}) => {
    try {
      localStorage.setItem(
        'skillbridgeAccountAnalysis',
        JSON.stringify({
          skillGapId: skillGapId || null,
          careerGoal: careerGoal || null,
          updatedAt: new Date().toISOString(),
        })
      );
    } catch {
      // API-backed updates still succeed when browser storage is unavailable.
    }
  };

  // Add a Sign out button to pages for signed-in users.
  const addSignOutButton = () => {
    if (!readSession()) return;

    // Public pages do not get the button.
    const page = window.location.pathname.split('/').pop().replace(/\.html$/, '');
    if (['', 'index', 'signin', 'signup'].includes(page)) return;

    const sidebar = document.querySelector('aside[id$="sidebar"]');
    const header = document.querySelector('header');
    const nav = sidebar?.querySelector('nav');

    if (!nav && !header) return;

    const button = document.createElement('button');
    button.type = 'button';
    button.dataset.signOut = '';
    button.textContent = 'Sign out';
    button.className = sidebar
      ? 'w-full rounded-lg px-3 py-2.5 text-left font-semibold text-red-700 hover:bg-[#FFF0EF]'
      : 'rounded-lg px-3 py-2 text-xs font-semibold text-red-700 hover:bg-[#FFF0EF]';

    button.addEventListener('click', () => {
      if (!window.confirm('Sign out of this browser?')) return;
      clearSession();
      window.location.href = 'signin.html';
    });

    if (nav) {
      nav.append(button);
      return;
    }

    // Header-only pages have no spare width on mobile, so use a new row.
    const row = document.createElement('div');
    row.className = 'mx-auto flex max-w-[1280px] justify-end px-5 pt-2';
    row.append(button);
    header.after(row);
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', addSignOutButton);
  } else {
    addSignOutButton();
  }


  // The "update your roadmap" prompt, shown after the user edits their skills.
  // The user decides: nothing is regenerated until they press the button.
  const createRoadmapUpdatePrompt = ({ roadmapId, onUpdated }) => {
    const box = document.createElement('section');
    box.className =
      'mt-4 rounded-xl border border-[#E4D3F2] bg-[#F4EFFF] p-4';
    box.setAttribute('aria-label', 'Roadmap update');

    const title = document.createElement('h3');
    title.className = 'text-sm font-bold text-[#181445]';
    title.textContent = 'You changed your skills. Update your roadmap?';

    const copy = document.createElement('p');
    copy.className = 'mt-1 text-xs leading-5 text-[#625B6D]';
    copy.textContent =
      'Tasks you started or finished stay as they are. Tasks still to do are replaced with a plan for your new skills.';

    const message = document.createElement('p');
    message.className = 'mt-2 text-xs text-[#625B6D]';
    message.setAttribute('role', 'status');

    const button = document.createElement('button');
    button.type = 'button';
    button.className =
      'mt-3 rounded-lg bg-[#731F94] px-3 py-2.5 text-xs font-semibold text-white hover:bg-[#8F08B8]';
    button.textContent = 'Update roadmap';

    button.addEventListener('click', async () => {
      const stopLoading = setLoading(button, 'Updating roadmap…');
      message.classList.remove('text-red-700');
      message.textContent = '';

      try {
        const response = await request(
          `/api/v1/roadmaps/${encodeURIComponent(roadmapId)}/regenerate`,
          { method: 'POST' }
        );

        stopLoading();
        button.remove();
        title.textContent = 'Your roadmap is up to date.';
        copy.textContent =
          'Your started and finished tasks were kept, and the rest now match your new skills.';

        if (typeof onUpdated === 'function') {
          onUpdated(response?.data ?? response);
        }
      } catch (error) {
        stopLoading();
        message.classList.add('text-red-700');
        message.textContent =
          error.status === 503 || error.status === 502
            ? 'The AI service is busy right now. Your roadmap was not changed. Please try again in a few minutes.'
            : 'Your roadmap could not be updated and was not changed. Please try again.';
      }
    });

    box.append(title, copy, button, message);
    return box;
  };

  window.SkillBridgeApi = {
    baseUrl,
    request,

    get: (path, options = {}) =>
      request(path, { ...options, method: 'GET' }),

    post: (path, body, options = {}) =>
      request(path, { ...options, method: 'POST', body }),

    put: (path, body, options = {}) =>
      request(path, { ...options, method: 'PUT', body }),

    patch: (path, body, options = {}) =>
      request(path, { ...options, method: 'PATCH', body }),

    delete: (path, options = {}) =>
      request(path, { ...options, method: 'DELETE' }),

    session: readSession,
    setSession,
    clearSession,
    setLoading,
    showStatus,
    createRoadmapUpdatePrompt,
    refreshAnalysisArtifacts,
    setAnalysisContext,
    getSurveyProfile,
    currencies: CURRENCIES,
    currencyOf,
    formatMoney,

    unwrap: (response) => response?.data ?? response,
  };
})();
