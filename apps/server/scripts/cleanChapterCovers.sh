#!/bin/bash

if [ -z "$1" ]; then
  echo "Usage: $0 /path/to/folder"
  exit 1
fi

FOLDER="$1"

if [ ! -d "$FOLDER" ]; then
  echo "Error: $FOLDER is not a valid directory."
  exit 1
fi

find "$FOLDER" -type f -name ".cover.chapter*" -exec rm -f {} +
find "$FOLDER" -type f -name ".cover.manga*" -exec rm -f {} +

echo "Cleaned all .cover.chapter* and .cover.manga* files in $FOLDER"