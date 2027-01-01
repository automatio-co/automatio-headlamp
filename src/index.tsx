// Copyright (c) 2027 Automatio OÜ
// SPDX-License-Identifier: MIT

import {
  registerDetailsViewHeaderAction,
  registerPluginSettings,
  registerRoute,
  registerSidebarEntry,
} from '@kinvolk/headlamp-plugin/lib';
import { AnswersPage } from './AnswersPage';
import { ApiKeyField } from './ApiKeyField';
import { AskAction } from './AskDialog';
import { getApiKey, PLUGIN_NAME } from './config';
import { startLooking } from './tasks';

registerPluginSettings(PLUGIN_NAME, ApiKeyField, false);

registerDetailsViewHeaderAction(AskAction);

registerSidebarEntry({
  parent: null,
  name: PLUGIN_NAME,
  label: 'Automatio',
  url: '/automatio',
  icon: 'mdi:text-search',
});

registerRoute({
  path: '/automatio',
  name: PLUGIN_NAME,
  sidebar: PLUGIN_NAME,
  exact: true,
  component: AnswersPage,
});

startLooking(getApiKey);
