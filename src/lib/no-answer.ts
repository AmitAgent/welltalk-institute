/** The connection broke or the server failed. It may have been saved all the same, so the person looks first. */
export const NO_ANSWER =
  "We got no answer. What you wrote is still here. Check the connection, and see whether it was saved before you try again.";
/** For a form whose fields are emptied, such as a password. */
export const NO_ANSWER_EMPTY =
  "We got no answer. Check the connection and try again.";

/** Asks the server. Without an answer the form stays, instead of the error page that would throw the words away. */
export async function orNoAnswer<T>(
  ask: () => Promise<T>,
  lost: () => T,
): Promise<T> {
  try {
    return await ask();
  } catch (error) {
    // Next.js moves to another page by throwing.
    if (String((error as { digest?: string }).digest).startsWith("NEXT_"))
      throw error;
    return lost();
  }
}
