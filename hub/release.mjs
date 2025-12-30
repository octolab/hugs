// The version of this Hugs: the release tag without v. cd.yml refuses a release whose tag is not v<VERSION>, and a
// release note and metadata.version of the skill hugs-it name the same version. What Hugs writes into a showcase as
// its builder names it.

export const VERSION = '0.2.7';
export const REPOSITORY = 'octolab/hugs';
export const BUILDER = `${REPOSITORY}@v${VERSION}`;
