# Cross-platform Makefile. Works whether GNU Make picks cmd.exe (Windows
# default) or /bin/sh (when invoked from bash / msys / git-bash).
# All commands delegate to npm scripts so behaviour matches `npm run X`.

.DEFAULT_GOAL := help
.PHONY: help install dev build preview lint typecheck clean rebuild package release reinstall

help:
	@echo Targets:
	@echo   install    - Install npm dependencies
	@echo   dev        - Start Vite dev server with HMR
	@echo   build      - Type-check and produce dist/
	@echo   preview    - Serve the production build locally
	@echo   lint       - Run TypeScript type-check
	@echo   typecheck  - Alias for lint
	@echo   clean      - Remove dist/ and data-gen.zip
	@echo   rebuild    - Clean then build
	@echo   package    - Build then zip dist/ to data-gen.zip
	@echo   release    - Clean, build, and zip
	@echo   reinstall  - Drop node_modules and reinstall

install:
	npm install

dev:
	npm run dev

build:
	npm run build

preview:
	npm run preview

lint:
	npm run lint

typecheck: lint

clean:
	npm run clean

rebuild: clean build

package: build
	npm run package

release: clean package

reinstall:
	npx rimraf node_modules
	npm install
