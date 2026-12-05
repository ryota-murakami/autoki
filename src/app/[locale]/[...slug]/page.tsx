import { notFound } from "next/navigation";

/** Unknown path under a real language prefix. Renders that language's 404. */
export default function UnknownLocalePage(): never {
  notFound();
}
