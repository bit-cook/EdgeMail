import { Check, Loader2 } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import type { UiLanguage } from "../../../shared/extensions";
import { Button } from "~/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "~/components/ui/dialog";
import { Switch } from "~/components/ui/switch";
import { useLanguageSettings, useSaveLanguageSettings } from "~/lib/extensions";
import { useI18n } from "~/lib/i18n";
import { cn } from "~/lib/utils";

/** The interface language extension: a local choice with optional account sync. */
export function LanguageSettingsDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
	const { t, language: currentLanguage, setLanguage: applyLanguage } = useI18n();
	const { data, isPending, isError } = useLanguageSettings(open);
	const save = useSaveLanguageSettings();
	const [enabled, setEnabled] = useState(true);
	const [language, setLanguage] = useState<UiLanguage>(currentLanguage);

	useEffect(() => {
		if (!data) return;
		setEnabled(data.enabled);
		setLanguage(data.configured ? data.language : currentLanguage);
	}, [data, currentLanguage]);

	const submit = async (event: React.FormEvent) => {
		event.preventDefault();
		try {
			const saved = await save.mutateAsync({ enabled, language });
			applyLanguage(saved.language);
			toast(saved.language === "zh" ? "语言设置已保存。" : "Language settings saved.");
			onOpenChange(false);
		} catch (error) {
			toast.error(t("Couldn't save language settings: {message}", { message: (error as Error).message }));
		}
	};

	return (
		<Dialog open={open} onOpenChange={onOpenChange}>
			<DialogContent className="sm:max-w-md">
				<DialogHeader>
					<DialogTitle>{t("Language")}</DialogTitle>
					<DialogDescription>{t("Choose the interface language. Enable sync to apply this choice on every device.")}</DialogDescription>
				</DialogHeader>
				{isPending ? (
					<Loader2 className="mx-auto my-8 size-5 animate-spin text-muted-foreground" />
				) : isError ? (
					<p className="py-6 text-center text-sm text-destructive">{t("Couldn't load language settings.")}</p>
				) : (
					<form onSubmit={submit} className="flex flex-col gap-5">
						<div className="grid grid-cols-2 gap-2" role="group" aria-label={t("Interface language")}>
							{(["zh", "en"] as const).map((value) => (
								<button
									key={value}
									type="button"
									aria-pressed={language === value}
									onClick={() => setLanguage(value)}
									className={cn(
										"flex items-center justify-center gap-2 rounded-xl border px-4 py-3 text-sm font-medium transition-colors",
										language === value ? "border-primary bg-primary/10 text-foreground" : "border-border text-muted-foreground hover:bg-mail-hover",
									)}
								>
									{language === value && <Check className="size-4" aria-hidden />}
									{value === "zh" ? "中文" : "English"}
								</button>
							))}
						</div>
						<label className="flex items-center justify-between gap-4 rounded-lg border p-3">
							<span className="flex flex-col gap-0.5">
								<span className="text-sm font-medium">{t("Enable language sync")}</span>
								<span className="text-xs text-muted-foreground">{t("Sync this language choice to your account.")}</span>
							</span>
							<Switch checked={enabled} onCheckedChange={setEnabled} aria-label={t("Enable language sync")} />
						</label>
						<DialogFooter>
							<Button type="submit" disabled={save.isPending}>
								{save.isPending && <Loader2 className="size-4 animate-spin" aria-hidden />}
								{t("Save")}
							</Button>
						</DialogFooter>
					</form>
				)}
			</DialogContent>
		</Dialog>
	);
}
