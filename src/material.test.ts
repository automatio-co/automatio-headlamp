// Copyright (c) 2027 Automatio OÜ
// SPDX-License-Identifier: MIT

import { buildGoal } from './goal';
import { describe as describeObject } from './material';

const POD = {
  kind: 'Pod',
  apiVersion: 'v1',
  metadata: {
    name: 'checkout-5d8c7b9f6-abcde',
    namespace: 'shop',
    ownerReferences: [{ name: 'checkout-5d8c7b9f6' }],
  },
  spec: {
    nodeName: 'worker-3',
    containers: [
      {
        name: 'app',
        image: 'harbor.acme.example/shop/checkout:4.2.0',
        env: [{ name: 'DB_PASSWORD', value: 'hunter2' }],
      },
      { name: 'proxy', image: 'nginx:1.27.0' },
    ],
  },
  status: {
    phase: 'Running',
    conditions: [{ type: 'Ready', status: 'False', reason: 'ContainersNotReady' }],
    containerStatuses: [
      {
        name: 'app',
        restartCount: 7,
        state: { waiting: { reason: 'CrashLoopBackOff', message: 'back-off 5m0s restarting' } },
        lastState: { terminated: { reason: 'OOMKilled', exitCode: 137 } },
      },
    ],
  },
};

describe('describe', () => {
  it('tells the state of a pod without the names of the cluster', () => {
    const text = describeObject(
      POD,
      [
        { type: 'Normal', reason: 'Pulled', message: 'fine' },
        {
          type: 'Warning',
          reason: 'BackOff',
          message: 'Back-off restarting pod checkout-5d8c7b9f6-abcde_shop on worker-3, checkout',
          count: 12,
        },
      ],
      'v1.38.0'
    );

    expect(text).toBe(
      [
        'Kind: Pod (v1)',
        'Kubernetes: v1.38.0',
        'Phase: Running',
        'Container app: image registry.example/IMAGE:4.2.0, 7 restarts',
        '  State: waiting, CrashLoopBackOff, back-off 5m0s restarting',
        '  Last state: terminated, OOMKilled, exit code 137',
        'Container proxy: image nginx:1.27.0',
        'Condition Ready: False, ContainersNotReady',
        'Event BackOff (12 times): Back-off restarting pod NAME_NAMESPACE on NODE, OWNER',
      ].join('\n')
    );
  });

  it('reads the containers of a deployment', () => {
    expect(
      describeObject(
        {
          kind: 'Deployment',
          metadata: { name: 'web' },
          spec: { template: { spec: { containers: [{ name: 'app', image: 'nginx:1' }] } } },
        },
        []
      )
    ).toBe('Kind: Deployment\nContainer app: image nginx:1');
  });

  it('reads the versions of a node, not its addresses', () => {
    const text = describeObject(
      {
        kind: 'Node',
        metadata: { name: 'worker-3' },
        status: {
          addresses: [{ address: '10.0.0.3' }],
          nodeInfo: { kubeletVersion: 'v1.38.0', osImage: 'Ubuntu 26.04', machineID: 'abc' },
        },
      },
      []
    );

    expect(text).toBe('Kind: Node\nNode: v1.38.0, Ubuntu 26.04');
  });
});

describe('buildGoal', () => {
  it('adds the instruction only to a description', () => {
    expect(buildGoal(' Why? ', '')).toBe('Why?');
    expect(buildGoal('Why?', 'Kind: Pod')).toMatch(/^Why\?\n\nThe text below .*\n\nKind: Pod$/);
  });
});
