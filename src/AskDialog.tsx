// Copyright (c) 2027 Automatio OÜ
// SPDX-License-Identifier: MIT

import { K8s, Router } from '@kinvolk/headlamp-plugin/lib';
import { ActionButton } from '@kinvolk/headlamp-plugin/lib/CommonComponents';
import {
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  MenuItem,
  TextField,
  Typography,
} from '@mui/material';
import React from 'react';
import { useHistory } from 'react-router-dom';
import { ApiKeyField } from './ApiKeyField';
import { useApiKey } from './config';
import { buildGoal, MAX_GOAL_LENGTH } from './goal';
import { describe, KubeEvent, KubeObject } from './material';
import { ask } from './tasks';

const EXAMPLES = [
  'What causes this problem, and how do I fix it?',
  'Is this a known bug in one of these versions? Link the issue and the release that fixes it.',
  'Which of these images are out of date, and what changed since? Link the release notes.',
  'What do these conditions and events mean? Link the documentation.',
];

interface AskDialogProps {
  object?: KubeObject;
  events: KubeEvent[];
  version?: string;
  onClose: () => void;
}

export function AskDialog({ object, events, version, onClose }: AskDialogProps) {
  const apiKey = useApiKey();
  const history = useHistory();
  const [question, setQuestion] = React.useState('');
  const [material, setMaterial] = React.useState(() =>
    object ? describe(object, events, version) : ''
  );
  const goal = buildGoal(question, material);
  const isTooLong = goal.length > MAX_GOAL_LENGTH;

  function submit() {
    ask(question, object ? `${object.kind} ${object.metadata.name}` : '', goal);
    onClose();
    history.push(Router.createRouteURL('automatio'));
  }

  return (
    <Dialog open onClose={onClose} maxWidth="md" fullWidth aria-labelledby="automatio-title">
      <DialogTitle id="automatio-title">Ask Automatio</DialogTitle>
      {apiKey === '' ? (
        <DialogContent>
          <ApiKeyField />
        </DialogContent>
      ) : (
        <DialogContent>
          {object && (
            <TextField
              select
              label="Examples"
              size="small"
              fullWidth
              margin="dense"
              value=""
              onChange={event => setQuestion(event.target.value)}
            >
              {EXAMPLES.map(example => (
                <MenuItem key={example} value={example}>
                  {example}
                </MenuItem>
              ))}
            </TextField>
          )}
          <TextField
            label="Question"
            multiline
            minRows={2}
            fullWidth
            margin="dense"
            value={question}
            onChange={event => setQuestion(event.target.value)}
          />
          {object && (
            <TextField
              label="Sent with the question"
              multiline
              minRows={6}
              maxRows={16}
              fullWidth
              margin="dense"
              value={material}
              onChange={event => setMaterial(event.target.value)}
              InputProps={{ sx: { fontFamily: 'monospace', fontSize: '0.8rem' } }}
            />
          )}
          <Typography variant="body2" color={isTooLong ? 'error' : undefined} sx={{ mt: 1 }}>
            {isTooLong
              ? `This is too long (${goal.length} of ${MAX_GOAL_LENGTH} characters). Shorten the text.`
              : object
              ? 'This goes to automatio.ai, with a short instruction. Names, addresses and secrets are left out in the usual places, not everywhere: read the text before you send it.'
              : 'The question goes to automatio.ai.'}
          </Typography>
        </DialogContent>
      )}
      <DialogActions>
        <Button onClick={onClose}>Cancel</Button>
        {apiKey !== '' && (
          <Button
            variant="contained"
            disabled={question.trim() === '' || isTooLong}
            onClick={submit}
          >
            Ask
          </Button>
        )}
      </DialogActions>
    </Dialog>
  );
}

/** The button in the header of the page of an object. */
export function AskAction({ item }: { item?: any }) {
  const [context, setContext] = React.useState<{ events: KubeEvent[]; version?: string }>();
  // A secret stays out of this, whatever is hidden in the text.
  if (!item?.jsonData || item.kind === 'Secret') {
    return null;
  }

  async function open() {
    // Both only help the answer: without the right to read them the question can still be asked.
    const [events, version] = await Promise.all([
      K8s.event.default.objectEvents(item).catch(() => []),
      K8s.getVersion(item.cluster).catch(() => undefined),
    ]);
    setContext({
      events: events.map((event: any) => event.jsonData ?? event),
      version: version?.gitVersion,
    });
  }

  return (
    <>
      <ActionButton description="Ask Automatio" icon="mdi:text-search" onClick={open} />
      {context && (
        <AskDialog
          object={{ ...item.jsonData, kind: item.kind }}
          {...context}
          onClose={() => setContext(undefined)}
        />
      )}
    </>
  );
}
