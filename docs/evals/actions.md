# Evaluation results

Model: `openai/gpt-oss-120b`. Each case ran 1 time(s) against the real model; checks are graded by code where possible and by a judge prompt only for tone.

| Category | Passed |
| -------- | ------ |
| tools | 12/13 |
| **Total** | **12/13** |

## Failures

### a new request does not repeat earlier items (tools)

- You: Add a task to apply for jobs every weekday at 9am.
- Companion: (no reply)
- Error: rate limited
