// The path beyond the 16-week roadmap: more First Step realms, the crossings
// between Steps, and the realms of later Steps. All content comes from the
// `ascension` section of data/roadmap.json, which you edit by hand.
//
// Rules:
// - Nodes unlock strictly in order. The first node unlocks when every roadmap
//   realm is complete (all weeks claimed and every tribulation passed).
//   Each later node unlocks when the node before it is complete.
// - A node still holding "To be defined" text can be seen but not progressed.
// - A realm is complete when all its stages are claimed with proof AND its trial
//   is passed. Its trial opens once every stage but the Peak is claimed, and the
//   Peak can only be claimed after the trial (the same rule as the roadmap realms).
// - A crossing (transition) is complete when its trial is passed.
import { hasText, isHttpUrl } from './validate.js';
import { realmStatus, currentStage } from './gating.js';

export function ascensionNodes(roadmap) {
  return Array.isArray(roadmap.ascension?.nodes) ? roadmap.ascension.nodes : [];
}

export function placeholderText(roadmap) {
  return roadmap.ascension?.placeholder ?? 'To be defined';
}

export function nodeById(roadmap, id) {
  return ascensionNodes(roadmap).find((n) => n.id === id);
}

/** True when the text is filled in: not empty and not the placeholder. */
export function isFilled(roadmap, text) {
  return hasText(text) && text.trim().toLowerCase() !== placeholderText(roadmap).trim().toLowerCase();
}

/** Labels of the fields still holding placeholder text. Empty means the node is defined. */
export function missingFields(roadmap, node) {
  const out = [];
  if (!isFilled(roadmap, node.name)) out.push('name');
  if (node.kind === 'realm') {
    for (const st of node.stages ?? []) if (!isFilled(roadmap, st.goal)) out.push(`${st.name} goal`);
  }
  if (!isFilled(roadmap, node.trial?.name)) out.push('trial name');
  if (!isFilled(roadmap, node.trial?.description)) out.push('trial description');
  return out;
}

export function isDefined(roadmap, node) {
  return missingFields(roadmap, node).length === 0;
}

function progress(state, node) {
  return state.ascension?.[node.id] ?? {};
}

export function stageClaim(state, node, i) {
  const c = progress(state, node).stages?.[i];
  return c && isHttpUrl(c.url) ? c : null;
}

export function claimedStages(state, node) {
  return (node.stages ?? []).filter((_, i) => stageClaim(state, node, i)).length;
}

export function isTrialPassed(state, node) {
  return hasText(progress(state, node).trial?.how);
}

export function isNodeComplete(roadmap, state, node) {
  if (!isDefined(roadmap, node) || !isTrialPassed(state, node)) return false;
  return node.kind !== 'realm' || claimedStages(state, node) === node.stages.length;
}

/** Every roadmap realm is complete: all weeks claimed and all tribulations passed. */
export function isRoadmapComplete(roadmap, state) {
  return roadmap.realms.every((r) => realmStatus(roadmap, state, r) === 'complete');
}

export function isNodeUnlocked(roadmap, state, id) {
  const nodes = ascensionNodes(roadmap);
  const idx = nodes.findIndex((n) => n.id === id);
  if (idx < 0) return false;
  if (idx === 0) return isRoadmapComplete(roadmap, state);
  return isNodeComplete(roadmap, state, nodes[idx - 1]);
}

/** What must be finished before this node opens, in words. */
export function unlockRequirement(roadmap, id) {
  const nodes = ascensionNodes(roadmap);
  const idx = nodes.findIndex((n) => n.id === id);
  if (idx <= 0) return 'Complete every realm of the 16-week roadmap, including its tribulations.';
  const prev = nodes[idx - 1];
  const prevName = isFilled(roadmap, prev.name) ? prev.name : `the ${prev.kind === 'realm' ? 'realm' : 'crossing'} before it`;
  return prev.kind === 'realm'
    ? `Complete ${prevName}: claim all its stages and pass its trial.`
    : `Pass the trial of ${prevName}.`;
}

/** 'locked' | 'undefined' (open but still "To be defined") | 'open' | 'complete' */
export function nodeStatus(roadmap, state, node) {
  if (isNodeComplete(roadmap, state, node) && isNodeUnlocked(roadmap, state, node.id)) return 'complete';
  if (!isNodeUnlocked(roadmap, state, node.id)) return 'locked';
  return isDefined(roadmap, node) ? 'open' : 'undefined';
}

function openBlocker(roadmap, state, node) {
  if (!isNodeUnlocked(roadmap, state, node.id)) return `Locked. ${unlockRequirement(roadmap, node.id)}`;
  if (!isDefined(roadmap, node)) return `Still to be defined: ${missingFields(roadmap, node).join(', ')}. Fill these in data/roadmap.json first.`;
  return null;
}

/** Why stage i of a realm node can't be claimed, or null if it can. */
export function stageBlocker(roadmap, state, node, i) {
  if (node.kind !== 'realm' || !node.stages?.[i]) return 'Unknown stage.';
  const blocked = openBlocker(roadmap, state, node);
  if (blocked) return blocked;
  if (stageClaim(state, node, i)) return 'Already claimed.';
  if (i > 0 && !stageClaim(state, node, i - 1)) return `Claim ${node.stages[i - 1].name} first. Stages are completed in order.`;
  if (i === node.stages.length - 1 && !isTrialPassed(state, node)) return 'Pass this realm’s trial before claiming its Peak.';
  return null;
}

/** Why the node's trial can't be attempted, or null if it can. */
export function trialBlocker(roadmap, state, node) {
  const blocked = openBlocker(roadmap, state, node);
  if (blocked) return blocked;
  if (isTrialPassed(state, node)) return 'Already passed.';
  if (node.kind === 'realm') {
    const needed = node.stages.length - 1;
    if (claimedStages(state, node) < needed) return `The trial opens at the Peak, once the first ${needed} stages are claimed.`;
  }
  return null;
}

/** The first node that isn't complete, with how far into it you are; null when all are complete. */
export function ascensionPosition(roadmap, state) {
  const nodes = ascensionNodes(roadmap);
  for (let i = 0; i < nodes.length; i++) {
    const node = nodes[i];
    if (isNodeComplete(roadmap, state, node)) continue;
    const claimed = node.kind === 'realm' ? claimedStages(state, node) : 0;
    const stageIndex = node.kind === 'realm' ? Math.min(claimed, node.stages.length - 1) : null;
    return { node, index: i, stageIndex, status: nodeStatus(roadmap, state, node) };
  }
  return null;
}

/** Number of ascension nodes completed in order (used for the avatar's evolution). */
export function ascensionCompleted(roadmap, state) {
  const nodes = ascensionNodes(roadmap);
  let n = 0;
  while (n < nodes.length && isNodeComplete(roadmap, state, nodes[n])) n++;
  return n;
}

/** The crossing that leads into a step, if any. */
export function crossingInto(roadmap, stepId) {
  return ascensionNodes(roadmap).find((n) => n.kind === 'transition' && n.to === stepId) ?? null;
}

export function realmsOfStep(roadmap, stepId) {
  return ascensionNodes(roadmap).filter((n) => n.kind === 'realm' && n.step === stepId);
}

/**
 * 'complete' | 'active' | 'locked'.
 * The First Step includes the roadmap realms plus its ascension realms.
 * A later Step is locked until the crossing into it is passed.
 */
export function stepState(roadmap, state, step) {
  const realms = realmsOfStep(roadmap, step.id);
  if (step.usesRoadmap) {
    const done = isRoadmapComplete(roadmap, state) && realms.every((n) => isNodeComplete(roadmap, state, n));
    return done ? 'complete' : 'active';
  }
  const crossing = crossingInto(roadmap, step.id);
  const entered = crossing ? isNodeComplete(roadmap, state, crossing) && isNodeUnlocked(roadmap, state, crossing.id) : false;
  if (!entered) return 'locked';
  return realms.length && realms.every((n) => isNodeComplete(roadmap, state, n) && isNodeUnlocked(roadmap, state, n.id)) ? 'complete' : 'active';
}

/**
 * Structural problems in the ascension section, as readable messages.
 * Used by the generator (which refuses to write bad data) and by the app
 * (which shows them instead of crashing when the file is hand-edited).
 */
export function ascensionErrors(roadmap) {
  const errors = [];
  const asc = roadmap.ascension;
  if (!asc || !Array.isArray(asc.nodes)) return ['The "ascension" section needs a "nodes" list.'];
  const stepIds = new Set((roadmap.steps ?? []).map((s) => s.id));
  const roadmapRealmIds = new Set((roadmap.realms ?? []).map((r) => r.id));
  const ids = new Set();
  const trialIds = new Set((roadmap.realms ?? []).map((r) => r.tribulation?.id));
  const subStages = roadmap.subStages ?? [];
  let lastStepNo = 1;
  asc.nodes.forEach((n, i) => {
    const where = `ascension node ${i + 1}${n?.id ? ` ("${n.id}")` : ''}`;
    if (!n || typeof n !== 'object') return errors.push(`${where} is not an object.`);
    if (!hasText(n.id) || !/^[a-z0-9-]+$/.test(n.id)) errors.push(`${where} needs an "id" of lowercase letters, digits and dashes.`);
    else if (ids.has(n.id) || roadmapRealmIds.has(n.id)) errors.push(`${where}: the id is used twice.`);
    ids.add(n.id);
    if (!hasText(n.name)) errors.push(`${where} needs a "name" (use "${placeholderText(roadmap)}" for now).`);
    if (!n.trial || !hasText(n.trial.id)) errors.push(`${where} needs a "trial" with an "id".`);
    else if (trialIds.has(n.trial.id)) errors.push(`${where}: trial id "${n.trial.id}" is used twice.`);
    else trialIds.add(n.trial.id);
    if (n.kind === 'realm') {
      if (!stepIds.has(n.step)) errors.push(`${where}: "step" must be one of ${[...stepIds].join(', ')}.`);
      const no = Number(String(n.step).replace('step-', ''));
      if (stepIds.has(n.step) && no !== lastStepNo) {
        errors.push(`${where}: a realm of ${n.step} must come after the crossing into ${n.step} and before the next crossing.`);
      }
      const names = (n.stages ?? []).map((s) => s?.name);
      if (!Array.isArray(n.stages) || names.join('|') !== subStages.join('|')) {
        errors.push(`${where} needs "stages" named ${subStages.join(', ')}, in that order, each with a "goal".`);
      }
    } else if (n.kind === 'transition') {
      if (!stepIds.has(n.from) || !stepIds.has(n.to)) errors.push(`${where}: "from" and "to" must be step ids.`);
      const from = Number(String(n.from).replace('step-', ''));
      const to = Number(String(n.to).replace('step-', ''));
      if (to !== from + 1) errors.push(`${where}: a crossing goes from one Step to the next.`);
      if (from !== lastStepNo) errors.push(`${where}: put the crossing after the last realm of ${n.from}.`);
      lastStepNo = to;
    } else {
      errors.push(`${where}: "kind" must be "realm" or "transition".`);
    }
  });
  return errors;
}

/** A display name that never shows a bare "To be defined". */
export function nodeLabel(roadmap, node) {
  if (isFilled(roadmap, node.name)) return node.name;
  const step = roadmap.steps.find((s) => s.id === (node.step ?? node.from));
  return node.kind === 'realm' ? `Unnamed realm of the ${step?.name ?? 'next step'}` : 'Unnamed crossing';
}

/**
 * Where you are on the whole path, for headings:
 * { onRoadmap, stepName, title, href, stage? (roadmap currentStage), node?, status? }
 */
export function cultivationPosition(roadmap, state) {
  const stage = currentStage(roadmap, state);
  const firstStep = roadmap.steps.find((s) => s.usesRoadmap) ?? roadmap.steps[0];
  if (!isRoadmapComplete(roadmap, state)) {
    return { onRoadmap: true, stepName: firstStep.name, title: `${stage.realm.name} · ${stage.subStage}`, href: `#/week/${stage.week}`, stage };
  }
  const pos = ascensionPosition(roadmap, state);
  if (!pos) {
    const last = roadmap.steps[roadmap.steps.length - 1];
    return { onRoadmap: false, stepName: last.name, title: 'The path is complete', href: '#/path', stage, complete: true };
  }
  const { node, stageIndex, status } = pos;
  const step = roadmap.steps.find((s) => s.id === (node.kind === 'realm' ? node.step : node.from));
  const title = node.kind === 'realm' ? `${nodeLabel(roadmap, node)} · ${node.stages[stageIndex].name}` : nodeLabel(roadmap, node);
  return { onRoadmap: false, stepName: step?.name ?? '', title, href: `#/ascend/${node.id}`, stage, node, status };
}
