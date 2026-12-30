// For the judging weeks: is the backend awake, and how much of the free plan's month is used so far?
//   node scripts/usage.ts
// Needs the AWS CLI, signed in to the account that owns the app. It only reads.
// Builds share the CPU allowance and are not in these numbers. Only the console's usage page has them.
import { execFileSync } from 'node:child_process';

const APP = 'third-plaza', REGION = process.env.AWS_REGION ?? 'us-east-2';
const aws = (...args: string[]) => JSON.parse(execFileSync('aws', [...args, '--region', REGION, '--output', 'json'], { encoding: 'utf8' }));
const now = new Date(), first = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));

/** One of Amplify's own counts, added up since the first of the month in UTC, which is when the allowances start again. */
function sum(name: string, env?: string): number {
	const dimensions = [`Name=AppName,Value=${APP}`, ...(env ? [`Name=EnvironmentName,Value=${env}`] : [])];
	const { Datapoints } = aws('cloudwatch', 'get-metric-statistics', '--namespace', 'AWS/AmplifyGen3', '--metric-name', name, '--dimensions', ...dimensions,
		'--start-time', first.toISOString(), '--end-time', now.toISOString(), '--period', '86400', '--statistics', 'Sum');
	return (Datapoints as { Sum: number }[]).reduce((all, day) => all + day.Sum, 0);
}

const { Status, DatabaseUsage } = aws('amplifygen3', 'app', 'get', '--app', APP).Backend;
const quiet = (now.getTime() - new Date(DatabaseUsage.LastUsedAt).getTime()) / 86_400_000;
const cpu = sum('ComputeCpuTime') / 3_600_000, bcu = DatabaseUsage.MonthlyBackendCapacityUnitHours;
console.table({
	'Backend': Status,
	'Backend last used': `${quiet.toFixed(1)} days ago (the free plan pauses it after 7)`,
	'Database': `${bcu.toFixed(2)} of 100 BCU-hours this month`,
	'Server CPU': `${cpu.toFixed(3)} of 5 vCPU-hours this month, builds not counted`,
	'Server kept warm': `${(sum('ComputeDuration') / 3_600_000).toFixed(1)} hours`,
	'Pages the server made': sum('ComputeInvocations'),
	'Production requests': sum('WebRequests', 'production'),
	'Production 5xx answers': sum('Web5xxErrors', 'production'),
	'Blocked by the firewall': sum('WafBlockedRequests', 'production')
});
if (Status !== 'READY') console.log(`The backend is ${Status}, so notes are unavailable. To wake it: aws amplifygen3 backend resume --app ${APP}`);
else if (quiet > 5) console.log('Nobody has used the backend for over five days. Open the live site and read a note, or it will be paused.');
if (cpu > 4 || bcu > 80) console.log('An allowance is nearly used up. Stop deploying until the first of the month.');
