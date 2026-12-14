/** Throttling is not relevant to deterministic E2E runs. */
export default function throttle<T extends (...args: never[]) => unknown>(fn: T): T {
	return fn;
}
