declare module '@svg-maps/brazil' {
  export interface SvgMapLocation {
    id: string;
    name: string;
    path: string;
  }

  export interface SvgMapDefinition {
    label: string;
    viewBox: string;
    locations: SvgMapLocation[];
  }

  const brazilMap: SvgMapDefinition;
  export default brazilMap;
}
