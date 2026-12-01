import cache from '../data/github-cache.json';
import profile from '../data/profile.json';
import skills from '../data/skills.json';
import explorations from '../data/explorations.json';
import certifications from '../data/certifications.json';
import timeline from '../data/timeline.json';

export { profile, skills, explorations, certifications, timeline };

type Repo = {
  telemetry: {
    stars: number; forks: number; openIssues: number; language: string | null; htmlUrl: string;
    updatedAt: string; pushedAt: string; license: string | null;
    latestCommit?: { sha: string; message: string; date: string; author: string } | null;
    latestRelease?: { tagName: string; name: string; publishedAt: string } | null;
  };
  languages?: { name: string; percent: number; percentDisplay: string; color: string }[];
};

/** Telemetry pre-fetched by the GitHub Action (scripts/update-github-cache.mjs). */
export function repo(fullName?: string): Repo | undefined {
  if (!fullName) return undefined;
  return (cache as { repos: Record<string, Repo> }).repos[fullName];
}
export const cacheDate = (cache as { generatedAt?: string }).generatedAt;

export const fmtDate = (d: string | Date) =>
  new Date(d).toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' });
export const pad = (n: number) => String(n).padStart(2, '0');
