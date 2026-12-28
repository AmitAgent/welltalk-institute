/** Files and browsers write line ends in different ways. The same list must compare as the same text. */
export const plainLines = (text: string) => text.replace(/\r\n?/g, "\n");
