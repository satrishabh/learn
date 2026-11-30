## Tools and agents

**Tool calling**: you describe functions with a JSON schema, the model returns a structured call, your code executes it and feeds the result back.

```python
tools = [{
  'name': 'get_progress',
  'description': 'Get a learner progress percentage for a topic',
  'input_schema': {
    'type': 'object',
    'properties': {'topic': {'type': 'string'}},
    'required': ['topic']
  }
}]
```

**The agent loop**: model thinks, calls a tool, observes the result, repeats until done. Always cap iterations and validate tool arguments.

## Model Context Protocol

**Model Context Protocol (MCP)** is an open standard for exposing tools, resources and prompts to any LLM client through an MCP server, so one integration works across many assistants.

**Multi-agent patterns**: planner + workers, reviewer/critic, router. Start with one agent and add more only if evaluation shows a gain.

**Safety:** least-privilege tools, human approval for destructive actions, and treat tool output as untrusted input (prompt injection).