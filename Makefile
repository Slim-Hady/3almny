.PHONY: up

up:
	docker compose up -d --wait --wait-timeout 90
	npx prisma generate
	npx prisma db push
	npm run dev
