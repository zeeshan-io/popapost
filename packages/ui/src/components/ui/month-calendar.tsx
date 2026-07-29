"use client";

import { useRef, type KeyboardEvent, type ReactNode } from "react";
import { cn } from "../../utils";

export interface MonthCalendarDay {
	date: string;
	dayOfMonth: number;
	isCurrentMonth: boolean;
}

export interface MonthCalendarProps<TDay extends MonthCalendarDay> {
	days: readonly TDay[];
	calendarLabel: string;
	getDayAriaLabel: (day: TDay) => string;
	onSelectDay: (day: TDay) => void;
	renderDayContent?: (day: TDay) => ReactNode;
	selectedDate?: string;
	todayDate?: string;
	weekdayLabels?: readonly string[];
	className?: string;
}

const DEFAULT_WEEKDAY_LABELS = [
	"Sunday",
	"Monday",
	"Tuesday",
	"Wednesday",
	"Thursday",
	"Friday",
	"Saturday",
];

export function MonthCalendar<TDay extends MonthCalendarDay>({
	days,
	calendarLabel,
	getDayAriaLabel,
	onSelectDay,
	renderDayContent,
	selectedDate,
	todayDate,
	weekdayLabels = DEFAULT_WEEKDAY_LABELS,
	className,
}: MonthCalendarProps<TDay>) {
	const dayButtons = useRef(new Map<string, HTMLButtonElement>());
	const currentMonthDays = days.filter((day) => day.isCurrentMonth);
	const tabbableDate = selectedDate ?? currentMonthDays[0]?.date;
	const hasValidShape = days.length === 42 && weekdayLabels.length === 7;

	function focusDay(day: TDay) {
		onSelectDay(day);
		requestAnimationFrame(() => dayButtons.current.get(day.date)?.focus());
	}

	function handleDayKeyDown(event: KeyboardEvent<HTMLButtonElement>, day: TDay) {
		const currentIndex = currentMonthDays.findIndex(
			(candidate) => candidate.date === day.date
		);
		if (currentIndex < 0) return;

		let nextIndex = currentIndex;
		switch (event.key) {
			case "ArrowLeft":
				nextIndex = currentIndex - 1;
				break;
			case "ArrowRight":
				nextIndex = currentIndex + 1;
				break;
			case "ArrowUp":
				nextIndex = currentIndex - 7;
				break;
			case "ArrowDown":
				nextIndex = currentIndex + 7;
				break;
			case "Home":
				nextIndex = 0;
				break;
			case "End":
				nextIndex = currentMonthDays.length - 1;
				break;
			default:
				return;
		}

		const nextDay = currentMonthDays[nextIndex];
		if (!nextDay) return;

		event.preventDefault();
		focusDay(nextDay);
	}

	if (!hasValidShape) return null;

	return (
		<div
			role="grid"
			aria-label={calendarLabel}
			className={cn(
				"min-w-0 overflow-hidden rounded-md border bg-card",
				className
			)}
		>
			<div role="row" className="grid grid-cols-7 border-b bg-muted">
				{weekdayLabels.map((label) => (
					<div
						key={label}
						role="columnheader"
						aria-label={label}
						className="flex h-10 min-w-0 items-center justify-center border-r px-1 text-xs font-semibold text-muted-foreground last:border-r-0"
					>
						<span className="md:hidden" aria-hidden="true">
							{label.slice(0, 1)}
						</span>
						<span className="hidden md:inline">{label}</span>
					</div>
				))}
			</div>

			<div role="rowgroup" className="grid grid-cols-7">
				{Array.from({ length: 6 }, (_, weekIndex) => (
					<div key={weekIndex} role="row" className="contents">
						{days.slice(weekIndex * 7, weekIndex * 7 + 7).map((day) => {
					const isSelected = day.date === selectedDate;
					const isToday = day.date === todayDate;
					const content = renderDayContent?.(day);

					if (!day.isCurrentMonth) {
						return (
							<div
								key={day.date}
								role="gridcell"
								aria-label={`${getDayAriaLabel(day)}, outside current month`}
								className="aspect-square min-w-0 border-r border-t bg-muted/30 p-1 text-xs text-muted-foreground/60 [&:nth-child(7n)]:border-r-0 md:aspect-auto md:min-h-28 md:p-2"
							>
								{day.dayOfMonth}
							</div>
						);
					}

					return (
						<div
							key={day.date}
							role="gridcell"
							className="aspect-square min-w-0 border-r border-t [&:nth-child(7n)]:border-r-0 md:aspect-auto md:min-h-28"
						>
							<button
								type="button"
								ref={(node) => {
									if (node) dayButtons.current.set(day.date, node);
									else dayButtons.current.delete(day.date);
								}}
								aria-label={getDayAriaLabel(day)}
								aria-pressed={isSelected}
								tabIndex={day.date === tabbableDate ? 0 : -1}
								onClick={() => onSelectDay(day)}
								onKeyDown={(event) => handleDayKeyDown(event, day)}
								className={cn(
									"flex size-full min-h-11 min-w-0 flex-col items-center gap-1 p-1 text-left outline-none transition-colors focus-visible:relative focus-visible:z-10 focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-inset md:items-stretch md:p-2",
									isSelected
										? "bg-primary-soft"
										: "bg-card hover:bg-muted/50"
								)}
							>
								<span
									className={cn(
										"flex size-6 shrink-0 items-center justify-center rounded-sm text-xs text-foreground md:size-auto md:justify-start md:text-sm",
										(isSelected || isToday) && "font-semibold text-primary",
										isToday && "ring-1 ring-primary md:ring-0"
									)}
								>
									{day.dayOfMonth}
									{isToday ? <span className="sr-only">, today</span> : null}
								</span>
								{content ? (
									<div className="min-w-0 flex-1 overflow-hidden md:overflow-visible">
										{content}
									</div>
								) : null}
							</button>
						</div>
					);
						})}
					</div>
				))}
			</div>
		</div>
	);
}