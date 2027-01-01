// Copyright (c) 2027 Automatio OÜ
// SPDX-License-Identifier: MIT

import { Box, Button, Link, TextField, Typography } from '@mui/material';
import React from 'react';
import { getApiKey, isApiKey, KEYS_URL, setApiKey } from './config';
import { startLooking } from './tasks';

/** The plugin's page in Headlamp's settings, and the first step of the first question. */
export function ApiKeyField() {
  const [text, setText] = React.useState(getApiKey);
  const [note, setNote] = React.useState('');
  const key = text.trim();
  const isWrong = key !== '' && !isApiKey(key);

  function save(event: React.FormEvent) {
    event.preventDefault();
    if (!isWrong) {
      setApiKey(key);
      setNote(key === '' ? 'The key was removed.' : 'Saved.');
      startLooking(getApiKey);
    }
  }

  return (
    <Box component="form" onSubmit={save} sx={{ maxWidth: 560 }}>
      <Box sx={{ display: 'flex', gap: 1, alignItems: 'flex-start' }}>
        <TextField
          label="API key of automatio.ai"
          type="password"
          autoComplete="off"
          size="small"
          fullWidth
          value={text}
          error={isWrong}
          helperText={isWrong ? 'This is not an API key.' : note}
          onChange={event => {
            setText(event.target.value);
            setNote('');
          }}
        />
        <Button type="submit" variant="contained">
          Save
        </Button>
      </Box>
      <Typography variant="body2" sx={{ mt: 1 }}>
        <Link href={KEYS_URL} target="_blank" rel="noopener noreferrer">
          Make a key
        </Link>{' '}
        with &quot;Agent runs&quot; ticked. &quot;Max credits per job&quot; limits what one question
        can spend. The key is kept as plain text in this browser, or in the Headlamp app, and goes
        only to automatio.ai. Empty the field to remove it.
      </Typography>
    </Box>
  );
}
