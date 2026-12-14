declare namespace App {
  interface Locals {
    captureSocialCard?: (card: import('./lib/social-cards').SocialCard | undefined) => void;
  }
}
