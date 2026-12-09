variable "region" {
  description = "AWS region for the registry."
  type        = string
  default     = "ap-south-1"
}

variable "github_repository" {
  description = "Repository allowed to push images, as owner/name."
  type        = string
  default     = "vhmkalinga/deploy-pulse"

  validation {
    condition     = can(regex("^[A-Za-z0-9-]+/[A-Za-z0-9._-]+$", var.github_repository))
    error_message = "Use owner/name without wildcards."
  }
}

variable "github_oidc_provider_arn" {
  description = "ARN of the account's existing GitHub Actions OIDC provider."
  type        = string
}
