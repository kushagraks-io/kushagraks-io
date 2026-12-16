import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, "..");
const configPath = path.join(__dirname, "config.json");
const outDir = path.join(__dirname, "data");
const outPath = path.join(outDir, "github.json");

const config = JSON.parse(fs.readFileSync(configPath, "utf8"));
const token = process.env.GITHUB_TOKEN;

if (!token) {
  console.log("No GITHUB_TOKEN found in environment; skipping live GitHub GraphQL fetch (render will fall back to existing data or sample data).");
  process.exit(0);
}

const query = `
query ProfileStats($login: String!) {
  user(login: $login) {
    login
    name
    followers {
      totalCount
    }
    contributionsCollection {
      totalCommitContributions
      restrictedContributionsCount
      totalPullRequestContributions
      totalIssueContributions
      contributionCalendar {
        totalContributions
        weeks {
          contributionDays {
            date
            contributionCount
            contributionLevel
          }
        }
      }
    }
    pullRequests {
      totalCount
    }
    issues {
      totalCount
    }
    repositories(first: 100, ownerAffiliations: OWNER, isFork: false, privacy: PUBLIC, orderBy: {field: UPDATED_AT, direction: DESC}) {
      totalCount
      nodes {
        name
        stargazerCount
        languages(first: 10, orderBy: {field: SIZE, direction: DESC}) {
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
  const res = await fetch("https://api.github.com/graphql", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      "User-Agent": `${config.username}-profile-cards`,
    },
    body: JSON.stringify({
      query,
      variables: { login: config.username },
    }),
  });

  if (!res.ok) {
    const body = await res.text();
    throw new Error(`GitHub GraphQL HTTP ${res.status}: ${body}`);
  }

  const json = await res.json();
  if (json.errors) {
    throw new Error(`GitHub GraphQL errors: ${JSON.stringify(json.errors)}`);
  }

  const u = json.data?.user;
  if (!u) {
    throw new Error(`GitHub user "${config.username}" not found.`);
  }

  const repos = u.repositories?.nodes || [];
  let totalStars = 0;
  const langMap = new Map();

  for (const repo of repos) {
    totalStars += repo.stargazerCount || 0;
    for (const edge of repo.languages?.edges || []) {
      const name = edge.node.name;
      const prev = langMap.get(name) || { name, color: edge.node.color || "#E1141A", size: 0 };
      prev.size += edge.size || 0;
      langMap.set(name, prev);
    }
  }

  const languages = Array.from(langMap.values()).sort((a, b) => b.size - a.size);
  const cc = u.contributionsCollection;
  const weeks = cc.contributionCalendar?.weeks || [];

  const payload = {
    fetchedAt: new Date().toISOString(),
    sample: false,
    username: u.login,
    followers: u.followers?.totalCount || 0,
    stats: {
      commits: (cc.totalCommitContributions || 0) + (cc.restrictedContributionsCount || 0),
      prs: Math.max(u.pullRequests?.totalCount || 0, cc.totalPullRequestContributions || 0),
      issues: Math.max(u.issues?.totalCount || 0, cc.totalIssueContributions || 0),
      stars: totalStars,
      repos: u.repositories?.totalCount || repos.length,
    },
    calendar: {
      totalContributions: cc.contributionCalendar?.totalContributions || 0,
      weeks,
    },
    languages,
  };

  fs.mkdirSync(outDir, { recursive: true });
  fs.writeFileSync(outPath, JSON.stringify(payload, null, 2) + "\n", "utf8");
  console.log(
    `Fetched GitHub stats for ${u.login}: ${payload.calendar.totalContributions} contributions, ${payload.stats.commits} commits, ${payload.stats.repos} public repos, ${languages.length} languages.`
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
