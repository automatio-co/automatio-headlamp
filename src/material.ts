// Copyright (c) 2027 Automatio OÜ
// SPDX-License-Identifier: MIT

import { mask, maskImage, Names } from './mask';

/** The parts of a Kubernetes object that are read here. */
export interface KubeObject {
  kind: string;
  apiVersion?: string;
  metadata: { name: string; namespace?: string; ownerReferences?: { name: string }[] };
  spec?: any;
  status?: any;
}

export interface KubeEvent {
  type?: string;
  reason?: string;
  message?: string;
  count?: number;
}

const MAX_EVENTS = 20;

const line = (...parts: unknown[]) => parts.filter(Boolean).join(', ');

function containerState(name: string, state: any): string {
  if (state?.waiting) {
    return line(`${name}: waiting`, state.waiting.reason, state.waiting.message);
  }
  if (state?.terminated) {
    const { reason, message, exitCode, signal } = state.terminated;
    return line(
      `${name}: terminated`,
      reason,
      `exit code ${exitCode}`,
      signal && `signal ${signal}`,
      message
    );
  }
  return '';
}

function containers(object: KubeObject): string[] {
  const spec =
    object.spec?.template?.spec ?? object.spec?.jobTemplate?.spec?.template?.spec ?? object.spec;
  const statuses = [
    ...(object.status?.initContainerStatuses ?? []),
    ...(object.status?.containerStatuses ?? []),
  ];
  return [...(spec?.initContainers ?? []), ...(spec?.containers ?? [])].flatMap(container => {
    const status = statuses.find(({ name }) => name === container.name);
    return [
      line(
        `Container ${container.name}: image ${maskImage(container.image ?? '?')}`,
        status?.restartCount > 0 && `${status.restartCount} restarts`
      ),
      containerState('  State', status?.state),
      containerState('  Last state', status?.lastState),
    ];
  });
}

function namesOf(object: KubeObject): Names {
  const { name, namespace, ownerReferences = [] } = object.metadata;
  const names: Names = {};
  for (const owner of ownerReferences) {
    names[owner.name] = 'OWNER';
    // A deployment is not named in its pods, but its name is the start of its replica set's.
    names[owner.name.replace(/-[a-z0-9]{5,10}$/, '')] = 'OWNER';
  }
  const node = object.spec?.nodeName;
  return {
    ...names,
    ...(node && { [node]: 'NODE' }),
    ...(namespace && { [namespace]: 'NAMESPACE' }),
    [name]: 'NAME',
  };
}

/** What a stranger needs to know to explain the problem, without the names of this cluster. */
export function describe(object: KubeObject, events: KubeEvent[], version?: string): string {
  const info = object.status?.nodeInfo;
  const lines = [
    `Kind: ${object.kind}${object.apiVersion ? ` (${object.apiVersion})` : ''}`,
    version && `Kubernetes: ${version}`,
    info &&
      `Node: ${line(
        info.kubeletVersion,
        info.containerRuntimeVersion,
        info.osImage,
        info.kernelVersion,
        info.architecture
      )}`,
    object.status?.phase &&
      `Phase: ${line(object.status.phase, object.status.reason, object.status.message)}`,
    ...containers(object),
    ...(object.status?.conditions ?? []).map(
      (condition: any) =>
        `Condition ${condition.type}: ${line(
          condition.status,
          condition.reason,
          condition.message
        )}`
    ),
    ...events
      .filter(event => event.type !== 'Normal')
      .slice(0, MAX_EVENTS)
      .map(
        event =>
          `Event ${event.reason}${(event.count ?? 1) > 1 ? ` (${event.count} times)` : ''}: ${
            event.message
          }`
      ),
  ];
  return mask(lines.filter(Boolean).join('\n'), namesOf(object));
}
