mock_provider "aws" {}

variables {
  github_oidc_provider_arn = "arn:aws:iam::123456789012:oidc-provider/token.actions.githubusercontent.com"
}

run "secure_defaults" {
  command = plan

  assert {
    condition     = aws_ecr_repository.app.image_tag_mutability == "IMMUTABLE"
    error_message = "Image tags must be immutable."
  }

  assert {
    condition     = strcontains(aws_iam_role.publisher.assume_role_policy, "repo:vhmkalinga/deploy-pulse:ref:refs/heads/main")
    error_message = "Only the main branch may assume the publisher role."
  }
}

run "rejects_wildcard_repository" {
  command = plan

  variables {
    github_repository = "vhmkalinga/*"
  }

  expect_failures = [var.github_repository]
}
