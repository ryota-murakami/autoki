"use client";

import { useParams } from "next/navigation";
import EnglishNotFound from "@/app/_pages/en/not-found";
import JapaneseNotFound from "@/app/_pages/ja/not-found";
import KoreanNotFound from "@/app/_pages/ko/not-found";

/** 404 inside the layout that already set `lang`. */
export default function LocaleNotFound() {
  const locale = useParams().locale;
  if (locale === "en") return <EnglishNotFound />;
  if (locale === "ko") return <KoreanNotFound />;
  return <JapaneseNotFound />;
}
