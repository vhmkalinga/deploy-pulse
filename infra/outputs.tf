output "repository_url" {
  value = aws_ecr_repository.app.repository_url
}

output "publisher_role_arn" {
  value = aws_iam_role.publisher.arn
}
