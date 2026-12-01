const careerList = document.getElementById('career-path-list');
const pathForm = document.getElementById('path-search-form');
const pathSearch = document.getElementById('path-search');
const dashboardCta = document.getElementById('dashboard-cta');
const pathStatus = document.getElementById('career-path-status');
const opportunityCount = document.getElementById('career-opportunity-count');
const candidates = [];

const setStatus = (message, isError = false) => {
  pathStatus.textContent = message;
  pathStatus.classList.toggle('text-red-700', isError);
  pathStatus.classList.toggle('text-[#625B6D]', !isError);
};

const listFrom = (value) => {
  if (Array.isArray(value)) return value;
  for (const key of ['items', 'opportunities', 'matches', 'skillGaps', 'results']) {
    if (Array.isArray(value?.[key])) return value[key];
  }
  return [];
};

const makeText = (tag, className, value) => {
  const element = document.createElement(tag);
  element.className = className;
  element.textContent = value;
  return element;
};

const normalizeField = (field) => field.replace(/[^a-z]/gi, '').toLowerCase();
const roleFields = new Set([
  'careerPaths',
  'matchedCareerPaths',
  'careerPathways',
  'careerOptions',
  'careerRecommendations',
  'recommendedCareers',
  'recommendedCareerPath',
  'suggestedCareers',
  'recommendedRoles',
  'suggestedRoles',
  'targetRoles',
  'jobTitles',
  'recommendedJobTitles',
  'suggestedJobTitles',
  'jobRecommendations',
  'roles',
].map(normalizeField));

const extractRoleSuggestions = (analysisResult) => {
  const suggestions = [];
  const seen = new Set();
  const visit = (value, roleContext = false) => {
    if (typeof value === 'string') {
      if (roleContext && value.trim()) add(value.trim());
      return;
    }
    if (Array.isArray(value)) {
      value.forEach((item) => visit(item, roleContext));
      return;
    }
    if (!value || typeof value !== 'object') return;

    if (roleContext) {
      const title = Object.entries(value).find(([key, child]) => (
        ['jobtitle', 'targetjobtitle', 'targetrole', 'careertitle', 'roletitle', 'role', 'title', 'name', 'label']
          .includes(normalizeField(key))
        && typeof child === 'string'
        && child.trim()
      ))?.[1];
      if (title) {
        add(title.trim(), value);
        return;
      }
    }
    Object.entries(value).forEach(([key, child]) => {
      if (roleFields.has(normalizeField(key))) visit(child, true);
      else if (!roleContext && child && typeof child === 'object') visit(child);
    });
  };
const add = (title, details = {}) => {
  const key = title.toLowerCase();

  if (seen.has(key)) return;

  seen.add(key);

  const matchPercentage = Number(
    details.match_percentage ?? details.matchPercentage
  );

  suggestions.push({
    title,
    details,
    match: Number.isFinite(matchPercentage)
      ? { matchPercentage }
      : null,
  });
};

  visit(analysisResult);
  return suggestions;
};

const extractSkills = (...sources) => {
  const skills = new Set();
const skillFields = new Set([
  'currentSkills',
  'extractedSkills',
  'skills',
  'technicalSkills',
  'competencies',
  'skillsFound',
  'matchedSkills',
  'identifiedSkills',
  'identified_skills',
].map(normalizeField));
  const visit = (value, inSkillField = false) => {
    if (typeof value === 'string') {
      if (inSkillField && value.trim()) skills.add(value.trim().toLowerCase());
      return;
    }
    if (Array.isArray(value)) {
      value.forEach((item) => visit(item, inSkillField));
      return;
    }
    if (!value || typeof value !== 'object') return;
    if (inSkillField) {
      const skill = Object.entries(value).find(([key, child]) => (
        ['skill', 'name', 'label'].includes(normalizeField(key))
        && typeof child === 'string'
        && child.trim()
      ))?.[1];
      if (typeof skill === 'string' && skill.trim()) skills.add(skill.trim().toLowerCase());
      return;
    }
    Object.entries(value).forEach(([key, child]) => {
      visit(child, inSkillField || skillFields.has(normalizeField(key)));
    });
  };
  sources.forEach((source) => visit(source));
  return skills;
};

const normalizeSkill = (skill) => String(skill || '').trim().toLowerCase();

const addCareerCard = (candidate, index) => {
  // Job cards carry an opportunity. All other cards are AI career suggestions.
  const isJob = Boolean(candidate.opportunity);
  const card = document.createElement('article');
  card.className = 'career-card rounded-xl bg-white p-6 shadow-[0_1px_3px_rgba(24,20,69,0.08)] sm:p-8';
  card.dataset.role = candidate.title;
  const content = document.createElement('div');
  content.className = 'grid items-center gap-6 lg:grid-cols-[minmax(0,1.4fr)_minmax(280px,0.8fr)]';
  const description = document.createElement('div');
  const badges = document.createElement('div');
  badges.className = 'flex flex-wrap gap-1.5';
  badges.append(makeText('span', 'rounded-full bg-[#F2E8FA] px-2.5 py-1 text-[10px] font-semibold text-[#8527A1]',
    isJob ? 'Job listing' : candidate.isOwn ? 'Your own target role' : 'AI career suggestion'));
  description.append(badges, makeText('h2', 'mt-4 text-xl font-bold', candidate.title));

  const opportunity = candidate.opportunity;
  if (opportunity) {
    const details = [opportunity.company, opportunity.workMode, opportunity.location].filter(Boolean).join(' • ');
    if (details) description.append(makeText('p', 'mt-2 text-sm text-[#625B6D]', details));
    if (opportunity.requiredSkills?.length) {
      description.append(makeText('p', 'mt-3 text-xs leading-5 text-[#625B6D]', `Required skills: ${opportunity.requiredSkills.join(', ')}`));
    }
    const match = candidate.match;
    if (match?.explanation) {
      description.append(makeText('p', 'mt-4 rounded-lg bg-[#F5F0FD] p-4 text-xs leading-5 text-[#4A4455]', `Why this matches: ${match.explanation}`));
    } else if (candidate.overlap?.length) {
      description.append(makeText('p', 'mt-3 rounded-lg bg-[#F5F0FD] p-3 text-xs leading-5 text-[#625B6D]', `CV skills matching this opportunity: ${candidate.overlap.join(', ')}`));
    }
    if (opportunity.applicationUrl) {
      try {
        const applicationUrl = new URL(opportunity.applicationUrl);
        if (['http:', 'https:'].includes(applicationUrl.protocol)) {
          const link = makeText('a', 'mt-3 inline-block text-xs font-semibold text-[#731F94] underline', 'View opportunity');
          link.href = applicationUrl.href;
          link.target = '_blank';
          link.rel = 'noopener noreferrer';
          description.append(link);
        }
      } catch {
        setStatus(`This job has an invalid application link for ${candidate.title}.`, true);
      }
    }
  } else {
    const rationale = candidate.details?.reason || candidate.details?.rationale || candidate.details?.description;
    if (typeof rationale === 'string' && rationale.trim()) {
      description.append(makeText('p', 'mt-3 text-sm leading-5 text-[#625B6D]', rationale.trim()));
    }
    const fitSkills = candidate.details?.key_transferable_skills;
    if (Array.isArray(fitSkills) && fitSkills.length) {
      description.append(makeText('p', 'mt-3 text-xs leading-5 text-[#4A4455]', `Skills from your CV that fit: ${fitSkills.slice(0, 6).join(', ')}`));
    }
    const growSkills = candidate.details?.primary_gaps;
    if (Array.isArray(growSkills) && growSkills.length) {
      description.append(makeText('p', 'mt-1 text-xs leading-5 text-[#625B6D]', `To strengthen: ${growSkills.slice(0, 6).join(', ')}`));
    }
    if (candidate.isOwn) {
      description.append(makeText('p', 'mt-3 text-sm leading-5 text-[#625B6D]', 'This is the role you entered in your profile. Choose it if you want to work towards it.'));
    }
  }

  const actionPanel = document.createElement('div');
  actionPanel.className = 'rounded-xl bg-[#F5F0FD] p-5';
  if (candidate.match && Number.isFinite(candidate.match.matchPercentage)) {
    const score = Math.max(0, Math.min(100, candidate.match.matchPercentage));
    const calibration = makeText('p', 'text-[10px] font-bold uppercase tracking-wide text-[#81798B]', isJob ? 'Skill match' : 'AI estimate');
    const percentage = document.createElement('p');
    percentage.className = 'mt-1';
    percentage.append(makeText('strong', 'text-5xl font-extrabold text-[#8527A1]', `${score}%`), makeText('span', 'ml-1 text-xs', 'Fit'));
    const progress = document.createElement('div');
    progress.className = 'mt-1 h-2 overflow-hidden rounded-full bg-[#E5DDFA]';
    const fill = document.createElement('div');
    fill.className = 'h-full bg-[#8527A1]';
    fill.style.width = `${score}%`;
    progress.append(fill);
    actionPanel.append(calibration, percentage, progress);
    // Skill counts and chips come only from a saved job match.
    const matchedSkills = isJob ? candidate.match.matchedSkills || [] : [];
    if (isJob) {
      actionPanel.insertBefore(makeText('p', 'mt-4 text-[10px] font-medium',
        `${matchedSkills.length} matching skill${matchedSkills.length === 1 ? '' : 's'}`), progress);
    }
    const chips = document.createElement('div');
    chips.className = 'mt-3 flex flex-wrap gap-1 text-[10px]';
    matchedSkills.slice(0, 4).forEach((skill) => chips.append(makeText('span', 'rounded-full bg-[#EAE2FF] px-2 py-1 text-[#8527A1]', skill)));
    (isJob ? candidate.match.missingSkills || [] : []).slice(0, 2).forEach((skill) => chips.append(makeText('span', 'rounded-full bg-white px-2 py-1 text-[#81798B]', `Develop: ${skill}`)));
    if (chips.childElementCount) actionPanel.append(chips);
  } else if (candidate.overlap?.length) {
    actionPanel.append(makeText('p', 'text-xs font-semibold text-[#8527A1]', `${candidate.overlap.length} matching CV skill${candidate.overlap.length === 1 ? '' : 's'}`));
  } else {
    actionPanel.append(makeText('p', 'text-xs text-[#625B6D]', candidate.isOwn ? 'The role you entered' : 'Recommended by your CV analysis'));
  }
  const select = makeText('button', 'select-path mt-5 flex w-full items-center justify-center gap-2 rounded-lg bg-[#8527A1] px-4 py-3 text-sm font-semibold text-white hover:bg-[#6E2186]', 'Select & Build Roadmap');
  select.type = 'button';
  select.dataset.candidateIndex = String(index);
  actionPanel.append(select);
  content.append(description, actionPanel);
  card.append(content);
  careerList.append(card);
};

// Asks the backend to read the CV and suggest career paths. Used when the
// user has no career-path review yet (for example an older analysis).
const addDiscoveryCard = (message) => {
  const card = document.createElement('article');
  card.className = 'discover-card rounded-xl bg-white p-6 shadow-[0_1px_3px_rgba(24,20,69,0.08)] sm:p-8';
  card.append(
    makeText('h2', 'text-lg font-bold', 'Find career paths that fit your CV'),
    makeText('p', 'mt-2 text-sm leading-6 text-[#625B6D]', message),
  );
  const button = makeText('button', 'discover-paths mt-4 rounded-lg bg-[#8527A1] px-4 py-3 text-sm font-semibold text-white hover:bg-[#6E2186]', 'Find career paths from my CV');
  button.type = 'button';
  card.append(button);
  careerList.append(card);
};

const runDiscovery = async (button) => {
  const stopLoading = window.SkillBridgeApi.setLoading(button, 'Reading your CV…');
  setStatus('Finding career paths that fit your CV…');
  try {
    const cvId = localStorage.getItem('skillbridgeUploadedCvId');
    if (!cvId) throw new Error('Your uploaded CV could not be identified. Return to CV upload and try again.');
    const { industryFocus, careerStage } = await window.SkillBridgeApi.getSurveyProfile();
    if (!industryFocus || !careerStage) {
      throw new Error('Your industry focus and career stage are needed. Complete those questions in the survey (survey.html), then try again.');
    }
    window.SkillBridgeApi.unwrap(await window.SkillBridgeApi.post(
      `/api/v1/cvs/${encodeURIComponent(cvId)}/analyze`,
      { industryFocus, careerStage, primaryGoal: 'CV Review' },
    ));
    await loadCareerOptions();
  } catch (error) {
    setStatus(`Could not find career paths: ${error.message}`, true);
  } finally {
    stopLoading();
  }
};

careerList.addEventListener('click', (event) => {
  const button = event.target.closest('.discover-paths');
  if (button) runDiscovery(button);
});

const applySearch = () => {
  const query = pathSearch.value.trim().toLowerCase();
  const cards = [...careerList.querySelectorAll('.career-card')];
  let visible = 0;
  cards.forEach((card) => {
    const show = !query || card.textContent.toLowerCase().includes(query);
    card.hidden = !show;
    if (show) visible += 1;
  });
  if (query && !visible) setStatus('No CV recommendation or opportunity matches that search.');
};

pathForm.addEventListener('submit', (event) => {
  event.preventDefault();
  applySearch();
});
pathSearch.addEventListener('input', applySearch);

careerList.addEventListener('click', async (event) => {
  const button = event.target.closest('.select-path');
  if (!button) return;
  const candidate = candidates[Number(button.dataset.candidateIndex)];
  if (!candidate) return;

  const stopLoading = window.SkillBridgeApi.setLoading(button, 'Saving career goal…');
  setStatus(`Generating a skill-gap analysis for ${candidate.title}…`);
  try {
    const cvId = localStorage.getItem('skillbridgeUploadedCvId');
    if (!cvId) throw new Error('Your uploaded CV could not be identified. Return to CV upload and try again.');

    const { industryFocus, careerStage } = await window.SkillBridgeApi.getSurveyProfile();
    if (!industryFocus || !careerStage) {
      throw new Error('Your industry focus and career stage are needed to build an accurate roadmap. Complete those questions in the survey (survey.html), then try again.');
    }

    const analysis = window.SkillBridgeApi.unwrap(await window.SkillBridgeApi.post(
      `/api/v1/cvs/${encodeURIComponent(cvId)}/analyze`,
      {
        targetJobTitle: candidate.title,
        industryFocus,
        careerStage,
        primaryGoal: 'Gap Analysis',
      },
    ));
    if (!analysis?.skillGapId) throw new Error('The API response did not include a skill-gap analysis ID.');
    const artifactResults = await window.SkillBridgeApi.refreshAnalysisArtifacts({
      skillGapId: analysis.skillGapId,
      careerGoal: candidate.title,
      includeRoadmap: true,
    });

    localStorage.setItem('skillbridgeSkillGapId', analysis.skillGapId);
    localStorage.setItem('skillbridgeSelectedCareer', candidate.title);
    window.SkillBridgeApi.setAnalysisContext({ skillGapId: analysis.skillGapId, careerGoal: candidate.title });
    dashboardCta.setAttribute('aria-disabled', 'false');
    dashboardCta.classList.remove('pointer-events-none', 'opacity-50');
    const matchUpdated = artifactResults.find((result) => result.name === 'matches')?.ok;
    const roadmapUpdated = artifactResults.find((result) => result.name === 'roadmap')?.ok;
    setStatus(`${candidate.title} is saved. Your skill gap and profile are updated${matchUpdated ? ', along with your job matches' : ''}${roadmapUpdated ? ' and roadmap' : ''}. Continue to your dashboard.`);
  } catch (error) {
    setStatus(`Could not save this career goal: ${error.message}`, true);
  } finally {
    stopLoading();
  }
});

const loadCareerOptions = async () => {
  careerList.replaceChildren(makeText('p', 'rounded-xl bg-white p-5 text-sm text-[#625B6D]', 'Loading your CV analysis and matching opportunities…'));
  careerList.hidden = false;
  if (!window.SkillBridgeApi.session()) {
    if (opportunityCount) opportunityCount.textContent = '—';
    careerList.replaceChildren(makeText('p', 'rounded-xl bg-white p-5 text-sm text-[#625B6D]', 'Sign in to view career options based on your CV.'));
    setStatus('Your CV-based recommendations are available after you sign in.', true);
    return;
  }

  try {
    let cvId = localStorage.getItem('skillbridgeUploadedCvId');
    if (!cvId) {
      const cvs = listFrom(window.SkillBridgeApi.unwrap(await window.SkillBridgeApi.get('/api/v1/cvs/my-cvs')));
      const latestCv = [...cvs].sort((a, b) => Date.parse(b.createdAt || 0) - Date.parse(a.createdAt || 0))[0];
      cvId = latestCv?.id;
      if (cvId) {
        localStorage.setItem('skillbridgeUploadedCvId', cvId);
        localStorage.setItem('skillbridgeUploadedCvName', latestCv.fileName || 'Uploaded CV');
      }
    }
    if (!cvId) throw new Error('No uploaded CV was found. Complete the survey and upload your CV to continue.');

    // Saved matches are not created by a GET. Generate them first so a CV
    // analysis immediately has job-match cards, including on a fresh account.
    const matchingRefresh = await window.SkillBridgeApi.refreshAnalysisArtifacts();
    const results = await Promise.allSettled([
      window.SkillBridgeApi.get(`/api/v1/cvs/${encodeURIComponent(cvId)}/analysis`),
      window.SkillBridgeApi.get('/api/v1/skill-gaps'),
      window.SkillBridgeApi.get('/api/v1/opportunities'),
      window.SkillBridgeApi.get('/api/v1/matching'),
      window.SkillBridgeApi.get(`/api/v1/cvs/${encodeURIComponent(cvId)}/analyses`),
      window.SkillBridgeApi.get('/api/v1/profiles/me'),
    ]);
    const analysis = results[0].status === 'fulfilled' ? window.SkillBridgeApi.unwrap(results[0].value) : null;
    const gaps = results[1].status === 'fulfilled' ? listFrom(window.SkillBridgeApi.unwrap(results[1].value)) : [];
    const opportunities = results[2].status === 'fulfilled' ? listFrom(window.SkillBridgeApi.unwrap(results[2].value)) : [];
    const matches = results[3].status === 'fulfilled' ? listFrom(window.SkillBridgeApi.unwrap(results[3].value)) : [];
    const sourceErrors = results.flatMap((result, index) => (
      result.status === 'rejected'
        ? [`${['CV analysis', 'skill gaps', 'opportunities', 'job matches', 'career-path history', 'profile'][index]}: ${result.reason?.message || 'request failed'}`]
        : []
    ));
    if (!matchingRefresh.find((result) => result.name === 'matches')?.ok) {
      sourceErrors.push('job matches could not be refreshed');
    }
    const skillGap = gaps.find((gap) => gap.cvId === cvId)
      || gaps.find((gap) => gap.id === localStorage.getItem('skillbridgeSkillGapId'));
    // The 3-4 career paths come from the latest career-path review, so
    // they stay available after the user has chosen one.
    const history = results[4].status === 'fulfilled' ? listFrom(window.SkillBridgeApi.unwrap(results[4].value)) : [];
    const reviewResult = history.find((item) => (
      Array.isArray(item?.analysisResult?.matched_career_paths)
      && item.analysisResult.matched_career_paths.length > 0
    ))?.analysisResult || {};
    const needsDiscovery = !(reviewResult.matched_career_paths?.length > 0);
const analysisResult = {
  ...reviewResult,
  ...(skillGap?.analysisResult || {}),
  ...(analysis?.analysisResult || {}),
};
    const skills = extractSkills(analysisResult, skillGap);
    const recommendations = extractRoleSuggestions(analysisResult);

    // A role the user typed on the survey or profile is offered as one more
    // choice. It never limits the AI suggestions above.
    const remoteProfile = results[5].status === 'fulfilled'
      ? (window.SkillBridgeApi.unwrap(results[5].value)?.profile || {})
      : {};
    let ownRole = typeof remoteProfile.targetJobTitle === 'string' ? remoteProfile.targetJobTitle.trim() : '';
    if (!ownRole) {
      try {
        ownRole = String(JSON.parse(localStorage.getItem('skillbridge_survey') || '{}').data?.targetJobTitle || '').trim();
      } catch {
        ownRole = '';
      }
    }
    if (ownRole && !recommendations.some((item) => item.title.toLowerCase() === ownRole.toLowerCase())) {
      recommendations.push({ title: ownRole, details: {}, match: null, isOwn: true });
    }
    const matchByOpportunityId = new Map(matches.map((match) => [
      match.opportunityId || match.opportunity?.id,
      match,
    ]));
    const activeOpportunities = opportunities.filter((item) => !item.status || item.status === 'active');
    const matchedOpportunities = activeOpportunities.map((opportunity) => {
      const match = matchByOpportunityId.get(opportunity.id);
      const requiredSkills = [...(opportunity.requiredSkills || []), ...(opportunity.preferredSkills || [])];
      const overlap = requiredSkills.filter((skill) => skills.has(normalizeSkill(skill)));
      return { opportunity, match, overlap };
    }).filter((item) => item.match?.isRelevant === true);

    // Keep AI suggestions and every job listing as separate cards,
    // even when their titles are the same.
    matchedOpportunities.sort((a, b) => {
      const scoreA = Number.isFinite(a.match?.matchPercentage) ? a.match.matchPercentage : -1;
      const scoreB = Number.isFinite(b.match?.matchPercentage) ? b.match.matchPercentage : -1;
      return scoreB - scoreA || b.overlap.length - a.overlap.length;
    });
    const combined = [
      ...recommendations,
      ...matchedOpportunities.map(({ opportunity, match, overlap }) => (
        { title: opportunity.title, opportunity, match, overlap }
      )),
    ];

    candidates.splice(0, candidates.length, ...combined.filter((item) => item.title));
    careerList.replaceChildren();
    if (opportunityCount) opportunityCount.textContent = String(matchedOpportunities.length);
    if (!candidates.length) {
      careerList.append(makeText(
        'p',
        'rounded-xl bg-white p-5 text-sm leading-6 text-[#625B6D]',
        analysis
          ? 'Your CV analysis did not return career recommendations, and no close job matches were found. You can update your survey or upload a revised CV to try again.'
          : `CV analysis could not be loaded: ${results[0].status === 'rejected' ? results[0].reason.message : 'No analysis was returned.'}`,
      ));
      if (needsDiscovery) {
        addDiscoveryCard('We will read your CV and suggest career paths that fit it. You then choose the one you want to follow.');
      }
      setStatus(sourceErrors.length
        ? `Some data could not be loaded: ${sourceErrors.join('; ')}`
        : '');
      return;
    }

    if (needsDiscovery) {
      addDiscoveryCard('We have not suggested career paths from your CV yet. We will read it and suggest options that fit; you then choose one.');
    }
    candidates.forEach(addCareerCard);
    const previouslySelected = localStorage.getItem('skillbridgeSelectedCareer');
    if (previouslySelected && localStorage.getItem('skillbridgeSkillGapId')) {
      dashboardCta.setAttribute('aria-disabled', 'false');
      dashboardCta.classList.remove('pointer-events-none', 'opacity-50');
    }
    setStatus(sourceErrors.length
      ? `Some data could not be loaded: ${sourceErrors.join('; ')}`
      : `${candidates.length} career option${candidates.length === 1 ? '' : 's'} found.${matchedOpportunities.length ? '' : ' No close job matches were found.'}`);
  } catch (error) {
    careerList.replaceChildren(makeText('p', 'rounded-xl bg-white p-5 text-sm text-[#625B6D]', error.message));
    if (opportunityCount) opportunityCount.textContent = '—';
    setStatus(error.message, true);
  }
};

loadCareerOptions();
