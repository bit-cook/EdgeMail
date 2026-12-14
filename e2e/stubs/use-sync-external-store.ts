import { useCallback, useRef, useSyncExternalStore } from "react";

export { useSyncExternalStore };

type Subscribe = (onStoreChange: () => void) => () => void;

/** React 19 already provides the shim; this keeps Zustand on the same React instance in E2E. */
export function useSyncExternalStoreWithSelector<Snapshot, Selected>(
	subscribe: Subscribe,
	getSnapshot: () => Snapshot,
	getServerSnapshot: (() => Snapshot) | undefined,
	selector: (snapshot: Snapshot) => Selected,
	isEqual?: (previous: Selected, next: Selected) => boolean,
): Selected {
	const cached = useRef<{ snapshot: Snapshot; selected: Selected } | null>(null);
	const selectorRef = useRef(selector);
	const isEqualRef = useRef(isEqual);
	selectorRef.current = selector;
	isEqualRef.current = isEqual;

	const getSelection = useCallback(() => {
		const snapshot = getSnapshot();
		const previous = cached.current;
		if (previous && Object.is(previous.snapshot, snapshot)) return previous.selected;
		const selected = selectorRef.current(snapshot);
		if (previous && isEqualRef.current?.(previous.selected, selected)) {
			cached.current = { snapshot, selected: previous.selected };
			return previous.selected;
		}
		cached.current = { snapshot, selected };
		return selected;
	}, [getSnapshot]);

	const getServerSelection = getServerSnapshot ? () => selectorRef.current(getServerSnapshot()) : undefined;
	return useSyncExternalStore(subscribe, getSelection, getServerSelection);
}

export default useSyncExternalStoreWithSelector;
