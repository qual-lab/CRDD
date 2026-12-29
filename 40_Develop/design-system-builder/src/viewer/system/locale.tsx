/**
 * 見本の文言のロケール。
 *
 * @responsibility 見本に使うロケールを、ブランド・テーマと別に選び、この下の部品へ渡す。選べるロケールが一つなら、選択を出さない。
 * @trace ARCH-000003
 */
import { type ReactNode, useState } from "react";
import { createPortal, LocaleContext, locales, requested } from "./system.ts";
/** pick は、このページでロケールを選べるか。 */
export function LocaleScope({
  pick,
  children,
}: {
  pick: boolean;
  children: ReactNode;
}) {
  const asked = requested(),
    [locale, setLocale] = useState(asked.locale),
    choices = locales[asked.brand] ?? [],
    tools = document.getElementById("page-tools");
  return (
    <LocaleContext.Provider value={locale}>
      {pick &&
        choices.length > 1 &&
        tools &&
        createPortal(
          <label className="picker">
            ロケール{" "}
            <select
              value={locale}
              onChange={(e) => {
                setLocale(e.target.value);
              }}
            >
              {choices.map((l) => (
                <option key={l}>{l}</option>
              ))}
            </select>
          </label>,
          tools,
        )}
      {children}
    </LocaleContext.Provider>
  );
}
