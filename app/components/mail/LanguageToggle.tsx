import { Languages } from "lucide-react";
import { Button } from "~/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "~/components/ui/tooltip";
import { useI18n } from "~/lib/i18n";

export function LanguageToggle() {
	const { language, toggleLanguage, t } = useI18n();
	const label = language === "zh" ? t("Switch to English") : t("切换到中文");

	return (
		<Tooltip>
			<TooltipTrigger asChild>
				<Button
					variant="ghost"
					size="icon-lg"
					className="relative rounded-full"
					onClick={toggleLanguage}
					aria-label={label}
					title={label}
				>
					<Languages className="size-5" />
					<span className="absolute -right-0.5 -bottom-0.5 rounded-full border bg-background px-1 text-[9px] leading-none font-semibold text-muted-foreground">
						{language === "zh" ? "EN" : "中"}
					</span>
				</Button>
			</TooltipTrigger>
			<TooltipContent>{label}</TooltipContent>
		</Tooltip>
	);
}
