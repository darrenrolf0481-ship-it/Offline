import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';

import { createGithubConnection, githubChildEnv } from './lib/github-mcp';

const connection = createGithubConnection(async (token) => {
  // The SDK adds its own minimal defaults (PATH, HOME, ...) to this env.
  const transport = new StdioClientTransport({
    command: 'npx',
    args: ['-y', '@modelcontextprotocol/server-github'],
    env: githubChildEnv(token),
  });

  const client = new Client({ name: 'serena-hub', version: '1.0.0' }, { capabilities: {} });
  await client.connect(transport);
  return client;
});

/** `server.ts` removes the token from process.env at startup and passes it in explicitly. */
export async function getGithubMcpClient(token: string): Promise<Client> {
  if (!token) throw new Error('A GitHub token is required to connect to GitHub MCP');
  return connection.get(token);
}

export async function loadGithubMcpTools(token: string) {
  let client: Client | undefined;
  try {
    const connected = await getGithubMcpClient(token);
    client = connected;
    const toolsResponse = await connected.listTools();

    return toolsResponse.tools.map((tool) => ({
      name: tool.name,
      description: tool.description,
      inputSchema: tool.inputSchema,
      handler: async (args: Record<string, unknown>) => {
        const result = await connected.callTool({
          name: tool.name,
          arguments: args,
        });
        return result;
      },
    }));
  } catch (err) {
    console.error('Failed to load GitHub MCP Tools:', (err as Error).message);
    // A failed connect has already closed the previous account's client; a client that
    // connected but cannot list tools is closed here.
    if (client) await connection.release(client);
    return [];
  }
}
