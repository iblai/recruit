"use client";

import { useState, type ReactNode } from "react";
import { ArrowDown, ArrowUp, Plus, Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import {
  COURSE_LIMITS,
  splitList,
  type Lesson,
  type PageCourse,
} from "@/lib/recruit/landing-pages";

const ROW = "grid gap-2 rounded-lg border border-[var(--border-color,#e5e7eb)] bg-white p-2.5";
const empty = (): Lesson => ({ title: "", body: [] });

/**
 * A taster course's lessons (tst-04 to tst-06): Add lessons makes two, and removing the last one
 * removes the course. `version` remounts the typed paragraphs after a save.
 */
export function LessonsEditor({
  course,
  onChange,
  version,
  disabled = false,
}: {
  course?: PageCourse;
  onChange: (course: PageCourse | undefined) => void;
  version: string;
  disabled?: boolean;
}) {
  const t = useTranslations("lessons");
  // Bumped when lessons change places, so each paragraph box remounts with its own lesson's text.
  const [order, setOrder] = useState(0);
  const lessons = course?.lessons ?? [];
  const save = (next: Lesson[], moved = false) => {
    if (moved) setOrder((n) => n + 1);
    onChange(next.length ? { lessons: next } : undefined);
  };
  const edit = (i: number, patch: Partial<Lesson>) =>
    save(lessons.map((lesson, at) => (at === i ? { ...lesson, ...patch } : lesson)));
  const move = (i: number, to: number) => {
    const next = [...lessons];
    [next[i], next[to]] = [next[to], next[i]];
    save(next, true);
  };
  const icon = (label: string, onClick: () => void, off: boolean, child: ReactNode) => (
    <Tooltip>
      <TooltipTrigger
        render={
          <Button
            variant="ghost"
            size="icon-sm"
            onClick={onClick}
            disabled={disabled || off}
            aria-label={label}
          />
        }
      >
        {child}
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  );

  return (
    <div className="grid gap-3">
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="text-sm font-medium text-gray-900">{t("title")}</p>
          <p className="text-muted-foreground text-xs">{t("hint")}</p>
        </div>
        {course ? null : (
          <Button
            variant="outline"
            size="sm"
            disabled={disabled}
            onClick={() => save([empty(), empty()])}
          >
            <Plus data-icon="inline-start" aria-hidden /> {t("addLessons")}
          </Button>
        )}
      </div>
      {lessons.map((lesson, i) => {
        const n = i + 1;
        return (
          <div key={`${version}-${order}-${i}`} className={ROW}>
            <div className="flex items-center gap-0.5">
              <Input
                value={lesson.title}
                disabled={disabled}
                onChange={(e) => edit(i, { title: e.target.value })}
                placeholder={t("lessonTitle", { n })}
                aria-label={t("lessonTitle", { n })}
                className="mr-1.5 h-8 text-sm"
              />
              {icon(t("moveUp"), () => move(i, i - 1), i === 0, <ArrowUp aria-hidden />)}
              {icon(
                t("moveDown"),
                () => move(i, i + 1),
                i === lessons.length - 1,
                <ArrowDown aria-hidden />,
              )}
              {icon(
                t("remove"),
                () =>
                  save(
                    lessons.filter((_, at) => at !== i),
                    true,
                  ),
                false,
                <Trash2 aria-hidden />,
              )}
            </div>
            {/* Uncontrolled, so a typed line break survives until the lines are parsed. */}
            <Textarea
              rows={3}
              defaultValue={lesson.body.join("\n")}
              disabled={disabled}
              onChange={(e) => edit(i, { body: splitList(e.target.value, "\n") })}
              placeholder={t("textPlaceholder")}
              aria-label={t("text", { n })}
            />
            <Input
              value={lesson.question ?? ""}
              disabled={disabled}
              onChange={(e) => edit(i, { question: e.target.value || undefined })}
              placeholder={t("questionPlaceholder")}
              aria-label={t("question", { n })}
              className="h-8 text-sm"
            />
          </div>
        );
      })}
      {course && lessons.length < COURSE_LIMITS.lessons[1] ? (
        <Button
          variant="outline"
          size="sm"
          className="justify-start border-dashed"
          disabled={disabled}
          onClick={() => save([...lessons, empty()])}
        >
          <Plus data-icon="inline-start" aria-hidden /> {t("addLesson")}
        </Button>
      ) : null}
    </div>
  );
}
