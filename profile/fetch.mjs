import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');
const CONFIG_PATH = path.join(ROOT_DIR, 'profile', 'config.json');
const OUTPUT_PATH = path.join(ROOT_DIR, 'profile', 'data', 'github.json');
const GRAPHQL_ENDPOINT = 'https://api.github.com/graphql';

async function graphqlRequest(token, query, variables) {
  const res = await fetch(GRAPHQL_ENDPOINT, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      'User-Agent': 'itkhair05-profile-cards',
    },
    body: JSON.stringify({ query, variables }),
  });

  if (!res.ok) {
    const body = await res.text();
    throw new Error(`GitHub GraphQL API HTTP ${res.status}: ${body}`);
  }

  const json = await res.json();
  if (json.errors && json.errors.length > 0) {
    throw new Error(`GitHub GraphQL errors: ${JSON.stringify(json.errors)}`);
  }
  return json.data;
}

const OVERVIEW_QUERY = `
  query($login: String!) {
    user(login: $login) {
      login
      followers {
        totalCount
      }
      pullRequests(states: [OPEN, CLOSED, MERGED]) {
        totalCount
      }
      issues(states: [OPEN, CLOSED]) {
        totalCount
      }
      repositories(privacy: PUBLIC, ownerAffiliations: OWNER) {
        totalCount
      }
      contributionsCollection {
        contributionYears
        totalCommitContributions
        totalPullRequestContributions
        totalIssueContributions
        contributionCalendar {
          totalContributions
          weeks {
            contributionDays {
              date
              contributionCount
              weekday
            }
          }
        }
      }
    }
  }
`;

const YEAR_COMMITS_QUERY = `
  query($login: String!, $from: DateTime!, $to: DateTime!) {
    user(login: $login) {
      contributionsCollection(from: $from, to: $to) {
        totalCommitContributions
      }
    }
  }
`;

const REPOS_QUERY = `
  query($login: String!, $cursor: String) {
    user(login: $login) {
      repositories(
        first: 100
        after: $cursor
        privacy: PUBLIC
        ownerAffiliations: OWNER
        orderBy: { field: PUSHED_AT, direction: DESC }
      ) {
        pageInfo {
          hasNextPage
          endCursor
        }
        nodes {
          name
          isFork
          stargazerCount
          languages(first: 10, orderBy: { field: SIZE, direction: DESC }) {
            edges {
              size
              node {
                name
                color
              }
            }
          }
        }
      }
    }
  }
`;

async function main() {
  const token = process.env.GITHUB_TOKEN?.trim();
  if (!token) {
    console.log('GITHUB_TOKEN is not set. Skipping GitHub API fetch (cards will render with sample data).');
    return;
  }

  const config = JSON.parse(await fs.readFile(CONFIG_PATH, 'utf8'));
  const login = config.username;
  if (!login) {
    throw new Error('Missing "username" in profile/config.json');
  }

  console.log(`Fetching public GitHub data for ${login}...`);
  const overview = await graphqlRequest(token, OVERVIEW_QUERY, { login });
  const user = overview.user;
  if (!user) {
    throw new Error(`GitHub user "${login}" not found.`);
  }

  // Sum commit contributions across all active contribution years
  const years = user.contributionsCollection.contributionYears || [];
  let totalCommits = 0;
  if (years.length > 0) {
    for (const year of years) {
      const from = `${year}-01-01T00:00:00Z`;
      const to = `${year}-12-31T23:59:59Z`;
      const yrData = await graphqlRequest(token, YEAR_COMMITS_QUERY, { login, from, to });
      totalCommits += yrData.user?.contributionsCollection?.totalCommitContributions || 0;
    }
  } else {
    totalCommits = user.contributionsCollection.totalCommitContributions || 0;
  }

  // Paginate all public owned repositories to gather stars and language sizes
  let cursor = null;
  let hasNextPage = true;
  let totalStars = 0;
  const languageMap = new Map();

  while (hasNextPage) {
    const repoData = await graphqlRequest(token, REPOS_QUERY, { login, cursor });
    const connection = repoData.user.repositories;
    for (const repo of connection.nodes || []) {
      totalStars += repo.stargazerCount || 0;
      if (repo.isFork) continue;
      for (const edge of repo.languages?.edges || []) {
        const langName = edge.node?.name;
        if (!langName) continue;
        const existing = languageMap.get(langName) || {
          name: langName,
          size: 0,
          color: edge.node?.color || null,
        };
        existing.size += edge.size || 0;
        languageMap.set(langName, existing);
      }
    }
    hasNextPage = Boolean(connection.pageInfo?.hasNextPage);
    cursor = connection.pageInfo?.endCursor || null;
  }

  const languages = [...languageMap.values()].sort((a, b) => b.size - a.size);

  const payload = {
    fetchedAt: new Date().toISOString(),
    username: user.login,
    stats: {
      commits: totalCommits,
      prs: user.pullRequests?.totalCount || 0,
      issues: user.issues?.totalCount || 0,
      stars: totalStars,
      repos: user.repositories?.totalCount || 0,
      followers: user.followers?.totalCount || 0,
    },
    languages,
    calendar: user.contributionsCollection.contributionCalendar,
  };

  await fs.mkdir(path.dirname(OUTPUT_PATH), { recursive: true });
  await fs.writeFile(OUTPUT_PATH, JSON.stringify(payload, null, 2) + '\n', 'utf8');
  console.log(`Saved GitHub data to ${path.relative(ROOT_DIR, OUTPUT_PATH)}.`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
