import { getMessages, type Messages } from './messages'

const messages = getMessages()

/** The UI strings for the system language. */
export function useMessages(): Messages {
  return messages
}
