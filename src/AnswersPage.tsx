// Copyright (c) 2027 Automatio OÜ
// SPDX-License-Identifier: MIT

import { SectionBox } from '@kinvolk/headlamp-plugin/lib/CommonComponents';
import {
  Box,
  Button,
  Chip,
  Link,
  List,
  ListItemButton,
  ListItemText,
  Paper,
  Typography,
} from '@mui/material';
import React from 'react';
import Markdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { AskDialog } from './AskDialog';
import { getTasks, removeTask, subscribe, Task } from './tasks';

const STATES = { running: 'Working', done: 'Done', failed: 'Failed' } as const;
const COLORS = { running: 'info', done: 'success', failed: 'error' } as const;

const ANSWER_STYLE = {
  overflowWrap: 'anywhere',
  '& table': { borderCollapse: 'collapse', display: 'block', overflowX: 'auto' },
  '& th, & td': { border: 1, borderColor: 'divider', px: 1, py: 0.5, textAlign: 'left' },
  '& pre': { overflowX: 'auto', p: 1, bgcolor: 'action.hover' },
} as const;

/** Markup in an answer is shown as text, and a picture is a link: showing it loads nothing. */
function Answer({ text }: { text: string }) {
  const link = (href: string | undefined, children: React.ReactNode) => (
    <Link href={href} target="_blank" rel="noopener noreferrer">
      {children}
    </Link>
  );
  return (
    <Markdown
      remarkPlugins={[remarkGfm]}
      components={{
        a: ({ href, children }) => link(href, children),
        img: ({ src, alt }) => link(typeof src === 'string' ? src : undefined, alt || 'Picture'),
      }}
    >
      {text}
    </Markdown>
  );
}

function Details({ task }: { task: Task }) {
  return (
    <Paper variant="outlined" sx={{ p: 2, flex: 1, minWidth: 0 }}>
      <Typography variant="h6" component="h2" sx={{ whiteSpace: 'pre-wrap' }}>
        {task.question}
      </Typography>
      <Typography variant="body2" color="text.secondary">
        {[task.about, new Date(task.askedAt).toLocaleString()].filter(Boolean).join(', ')}
      </Typography>
      {task.state === 'done' ? (
        <Box sx={ANSWER_STYLE}>
          <Answer text={task.answer ?? ''} />
          <Typography variant="body2" color="text.secondary">
            Written by an LLM: check what matters. {task.credits} credits.
          </Typography>
        </Box>
      ) : (
        <Typography sx={{ my: 2 }}>
          {task.note ?? 'The agent is working. An answer usually takes a few minutes.'}
        </Typography>
      )}
      <Box sx={{ display: 'flex', gap: 1, mt: 2 }}>
        {task.state === 'done' && window.isSecureContext && (
          <Button onClick={() => navigator.clipboard.writeText(task.answer ?? '')}>Copy</Button>
        )}
        <Button onClick={() => removeTask(task.id)}>Remove</Button>
      </Box>
    </Paper>
  );
}

export function AnswersPage() {
  const tasks = React.useSyncExternalStore(subscribe, getTasks);
  const [chosen, setChosen] = React.useState<string>();
  const [isAsking, setIsAsking] = React.useState(false);
  const shown = tasks.find(({ id }) => id === chosen) ?? tasks[0];

  return (
    <SectionBox
      title="Automatio"
      headerProps={{
        actions: [
          <Button key="ask" variant="contained" onClick={() => setIsAsking(true)}>
            Ask a question
          </Button>,
        ],
      }}
    >
      {shown ? (
        <Box sx={{ display: 'flex', gap: 2, flexWrap: { xs: 'wrap', md: 'nowrap' }, pb: 2 }}>
          <List dense disablePadding sx={{ width: { xs: '100%', md: 300 }, flexShrink: 0 }}>
            {tasks.map(task => (
              <ListItemButton
                key={task.id}
                selected={task === shown}
                onClick={() => setChosen(task.id)}
              >
                <ListItemText
                  primary={task.question}
                  secondary={task.about}
                  primaryTypographyProps={{ noWrap: true }}
                  secondaryTypographyProps={{ noWrap: true }}
                />
                <Chip size="small" label={STATES[task.state]} color={COLORS[task.state]} />
              </ListItemButton>
            ))}
          </List>
          <Details task={shown} />
        </Box>
      ) : (
        <Typography sx={{ py: 2 }}>
          Open a pod, a node or another object and press &quot;Ask Automatio&quot; at the top of its
          page. The answers appear here.
        </Typography>
      )}
      {isAsking && <AskDialog events={[]} onClose={() => setIsAsking(false)} />}
    </SectionBox>
  );
}
