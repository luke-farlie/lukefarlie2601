declare namespace App {
  interface Locals {
    /** Draft client, set only by the /preview/ route */
    sanity?: import('@sanity/client').SanityClient
  }
}
