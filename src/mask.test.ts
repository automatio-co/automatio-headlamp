// Copyright (c) 2027 Automatio OÜ
// SPDX-License-Identifier: MIT

import { mask, maskImage } from './mask';

describe('maskImage', () => {
  it.each([
    ['nginx:1.99', 'nginx:1.99'],
    ['bitnami/redis', 'bitnami/redis'],
    ['ghcr.io/org/app:v1', 'ghcr.io/org/app:v1'],
    ['registry.k8s.io/pause:3.10', 'registry.k8s.io/pause:3.10'],
    ['harbor.acme.example/pay/api:2.4.1', 'registry.example/IMAGE:2.4.1'],
    ['localhost:5000/api', 'registry.example/IMAGE'],
    ['harbor.acme.example:8443/pay/api:2@sha256:abc', 'registry.example/IMAGE:2'],
  ])('%s', (image, masked) => {
    expect(maskImage(image)).toBe(masked);
  });
});

describe('mask', () => {
  const names = {
    'web-7d9f8c-x2x4z': 'NAME',
    'web-7d9f8c': 'OWNER',
    web: 'OWNER',
    shop: 'NAMESPACE',
  };

  it.each([
    [
      'restarting failed container web in pod web-7d9f8c-x2x4z_shop(0)',
      'restarting failed container OWNER in pod NAME_NAMESPACE(0)',
    ],
    ['webhook of web-7d9f8c, not myweb or web-app', 'webhook of OWNER, not myweb or web-app'],
    ['from 10.244.0.17:8080 and fd00:10:244::5', 'from IP:8080 and IP'],
    ['Get "https://10.1.2.3:10250/healthz"', 'Get "https://IP:10250/healthz"'],
    ['Get "https://registry-1.docker.io/v2/": EOF', 'Get "https://registry-1.docker.io/v2/": EOF'],
    ['Get "https://vault.acme.example:8200/v1/x"', 'Get "https://host.example/v1/x"'],
    ['dial tcp: lookup db.acme.example on 10.0.0.1:53', 'dial tcp: lookup host.example on IP:53'],
    ['pulling image "harbor.acme.example/pay/api:2"', 'pulling image "registry.example/IMAGE:2"'],
    ['Authorization: Bearer abcdefgh12345678', 'Authorization: …'],
    ['from 127.0.0.1:53 and [::1]:53', 'from 127.0.0.1:53 and [::1]:53'],
    ['see https://coredns.io/plugins/loop#x', 'see https://coredns.io/plugins/loop#x'],
    ['DB_PASSWORD=hunter2, x', 'DB_PASSWORD=…, x'],
    ['apiToken: "abc"', 'apiToken: "…"'],
    ['mail ops@acme.example', 'mail …@…'],
    ['uid 1b4e28ba-2fa1-11d2-883f-0016d3cca427', 'uid …'],
    ['at 2026-12-31 23:59:59 (exit code 137)', 'at 2026-12-31 23:59:59 (exit code 137)'],
    ['open /etc/nginx/nginx.conf: no such file', 'open /etc/nginx/nginx.conf: no such file'],
    [
      'strict decoding error: unknown field "spec.foo"',
      'strict decoding error: unknown field "spec.foo"',
    ],
  ])('%s', (text, masked) => {
    expect(mask(text, names)).toBe(masked);
  });

  it('keeps names that every cluster has', () => {
    expect(
      mask('pod in kube-system and default', { 'kube-system': 'NAMESPACE', default: 'NAMESPACE' })
    ).toBe('pod in kube-system and default');
  });
});
