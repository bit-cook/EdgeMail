import { useEffect } from "react";
import { useLanguageSettings } from "~/lib/extensions";
import { useI18n } from "~/lib/i18n";

/** Applies a saved account language without overwriting a browser-local choice before the first save. */
export function LanguageSync() {
	const { data } = useLanguageSettings();
	const { setLanguage } = useI18n();

	useEffect(() => {
		if (data?.enabled && data.configured) setLanguage(data.language);
	}, [data?.enabled, data?.configured, data?.language, setLanguage]);

	return null;
}
