// Copyright (c) 2027 Automatio OÜ
// SPDX-License-Identifier: MIT

/** Names of this one cluster, and what stands in the text instead. */
export type Names = Record<string, string>;

/** Names that say nothing about the owner of a cluster, and help to find the cause. */
const COMMON_NAMES =
  /^(default|kube-.*|coredns.*|etcd.*|calico.*|cilium.*|istio-system|cert-manager)$/;

const PUBLIC_HOSTS =
  /(^|\.)(docker\.io|docker\.com|ghcr\.io|github\.com|quay\.io|k8s\.io|kubernetes\.io|gcr\.io|pkg\.dev|mcr\.microsoft\.com|public\.ecr\.aws|nvcr\.io|elastic\.co|gitlab\.com|letsencrypt\.org|coredns\.io|cert-manager\.io|istio\.io|envoyproxy\.io|prometheus\.io|helm\.sh|nginx\.org)$/;

const SECRET_NAME = 'token|secret|session|passw(?:or)?d|pwd|api[-_]?key|credentials?|authorization';

const isPublic = (host: string) => PUBLIC_HOSTS.test(host.replace(/:\d+$/, '').toLowerCase());

const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** An image of a private registry says who somebody is, the tag does not. */
export function maskImage(image: string): string {
  const [host, ...path] = image.split('/');
  if (path.length === 0 || !/[.:]|^localhost$/.test(host) || isPublic(host)) {
    return image;
  }
  const tag = /:[\w.-]+(?=@|$)/.exec(path[path.length - 1])?.[0] ?? '';
  return `registry.example/IMAGE${tag}`;
}

/** Hides names, addresses and secrets in the usual places. It does not know every secret. */
export function mask(text: string, names: Names = {}): string {
  let result = text;
  // The longest first: the name of a pod starts with the name of its deployment.
  const own = Object.keys(names)
    .filter(name => name.length > 1 && !COMMON_NAMES.test(name))
    .sort((a, b) => b.length - a.length);
  for (const name of own) {
    result = result.replace(
      new RegExp(`(?<![A-Za-z0-9-])${escape(name)}(?![A-Za-z0-9-]*[A-Za-z0-9])`, 'g'),
      names[name]
    );
  }
  return result
    .replace(
      new RegExp(
        `((?:${SECRET_NAME})["']?\\s*[:=]\\s*["']?)(?:(?:bearer|basic)\\s+)?[^\\s"',;&]+`,
        'gi'
      ),
      '$1…'
    )
    .replace(/\b(bearer|basic)\s+[\w+/=.~-]{8,}/gi, '$1 …')
    .replace(/[\w.+-]+@[\w-]+(\.[\w-]+)+/g, '…@…')
    .replace(/\b[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}\b/gi, '…')
    .replace(/\b(sha256:)?[0-9a-f]{32,}\b/gi, '$1…')
    .replace(/\b(?=[\w-]*\d)(?=[\w-]*[A-Za-z])[\w-]{40,}\b/g, '…')
    .replace(/\b(?!127\.|0\.0\.0\.0)(\d{1,3}\.){3}\d{1,3}\b/g, 'IP')
    .replace(
      /(?<![\w:])(?!::1?(?![\w:]))(?=[0-9a-f:]*::|(?:[0-9a-f]{1,4}:){7})[0-9a-f:]{3,}(?:\.\d+)*(?![\w:])/gi,
      'IP'
    )
    .replace(/\b([a-z]+:\/\/)([^\s/"'?#\]),]+)/gi, (all, scheme, host) =>
      host === 'IP' || host.startsWith('IP:') || isPublic(host) ? all : `${scheme}host.example`
    )
    .replace(/\b(lookup )([\w.-]+)/g, (all, lookup, host) =>
      isPublic(host) ? all : `${lookup}host.example`
    )
    .replace(
      /(?<![\w./-])((?:[\w-]+\.)+[\w-]+(?::\d+)?|localhost:\d+)(\/[\w./-]+(?::[\w.-]+)?)/g,
      all => maskImage(all)
    );
}
