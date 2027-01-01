// Copyright (c) 2027 Automatio OÜ
// SPDX-License-Identifier: MIT

import { ConfigStore } from '@kinvolk/headlamp-plugin/lib';

export const PLUGIN_NAME = 'automatio';
export const KEYS_URL = 'https://automatio.ai/integrations?tab=api-keys';

const store = new ConfigStore<{ apiKey?: string }>(PLUGIN_NAME);

export const useApiKey = () => store.useConfig()()?.apiKey ?? '';
export const getApiKey = () => store.get()?.apiKey ?? '';
export const setApiKey = (apiKey: string) => store.update({ apiKey });

export const isApiKey = (text: string) => /^[\x21-\x7e]+$/.test(text);
