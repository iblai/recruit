import { getRequestConfig } from "next-intl/server";
import messages from "@/messages/en.json";

// English only: one catalog, no detection, cookie or profile sync (constitution V).
export default getRequestConfig(async () => ({ locale: "en", messages }));
