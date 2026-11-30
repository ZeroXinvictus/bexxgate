import { BexxState, ModelMapping, ProviderAccount, ProviderPriority } from "../types";

export interface RoutingPlan {
  steps: Array<{ provider: ProviderAccount; model: string; stepIndex: number }>;
  mapping?: ModelMapping;
}

export function cooldownOk(p: ProviderAccount, now = Date.now()): boolean {
  return p.enabled && p.cooldownUntil <= now;
}

export function pickKeyIndex(p: ProviderAccount, strategy: string): number {
  if (strategy === "round-robin") {
    const idx = p.roundRobinIndex % Math.max(1, p.modelIds.length);
    p.roundRobinIndex = (idx + 1) % Math.max(1, p.modelIds.length);
    return idx;
  }
  if (strategy === "least-used") {
    let best = 0;
    let bestVal = Infinity;
    for (let i = 0; i < p.modelIds.length; i++) {
      const v = p.leastUsed || 0;
      if (v < bestVal) {
        bestVal = v;
        best = i;
      }
    }
    p.leastUsed = (p.leastUsed || 0) + 1;
    return best;
  }
  return 0;
}

export function orderedProviders(
  state: BexxState,
  mapping: ModelMapping
): Array<{ provider: ProviderAccount; model: string; weight: number }> {
  const now = Date.now();
  const available: Array<{ provider: ProviderAccount; model: string; weight: number; order: number }> = [];

  const byPriority: ProviderPriority[] =
    mapping.strategy === "priority"
      ? [...mapping.providers].sort((a, b) => b.weight - a.weight)
      : mapping.providers;

  byPriority.forEach((pp, idx) => {
    const provider = state.providers.find((p) => p.id === pp.providerId);
    if (!provider) return;
    if (!cooldownOk(provider, now)) return;
    const modelIds =
      pp.modelIds.length > 0 ? pp.modelIds : provider.modelIds;
    if (modelIds.length === 0) return;
    const model = modelIds[idx % modelIds.length];
    available.push({ provider, model, weight: pp.weight, order: idx });
  });

  if (mapping.strategy === "round-robin") {
    available.sort((a, b) => a.provider.leastUsed - b.provider.leastUsed);
  } else if (mapping.strategy === "least-used") {
    available.sort((a, b) => a.provider.lastUsedAt - b.provider.lastUsedAt);
  } else {
    available.sort((a, b) => b.weight - a.weight || a.order - b.order);
  }

  return available;
}

export function buildPlan(state: BexxState, virtualModel: string): RoutingPlan {
  const mapping = state.modelMap.find((m) => m.virtualModel === virtualModel);
 if (mapping && !mapping.enabled) {
 return { steps: [], mapping };
 }
 if (!mapping) {
    const steps = state.providers
      .filter(
        (p) =>
          p.enabled &&
          cooldownOk(p) &&
          p.modelIds.some((m) => m === virtualModel)
      )
      .map((p, i) => ({ provider: p, model: virtualModel, stepIndex: i }));
    return { steps };
  }
  const steps = orderedProviders(state, mapping).map(
    (entry, i) => ({ ...entry, stepIndex: i })
  );
  return { steps, mapping };
}

export function markCooldown(state: BexxState, providerId: string, ms: number) {
  const p = state.providers.find((x) => x.id === providerId);
  if (!p) return;
  p.cooldownUntil = Math.max(p.cooldownUntil, Date.now() + ms);
}

export function markUsed(state: BexxState, providerId: string) {
  const p = state.providers.find((x) => x.id === providerId);
  if (!p) return;
  p.lastUsedAt = Date.now();
  p.leastUsed = (p.leastUsed || 0) + 1;
}
