import { lazy, type ComponentType, type LazyExoticComponent } from 'react';
import type {
  DimensionComponentProps,
  DimensionDescriptor,
  DimensionId,
  PortalEdge,
} from './dimensionTypes';

/**
 * Graph data structure managing dimension nodes, portal edges, dynamic registration,
 * destination validation, shortest-path traversal, and cached lazy components.
 */
export class WorldGraph {
  private nodes = new Map<DimensionId, DimensionDescriptor>();
  private edges = new Map<DimensionId, PortalEdge[]>();
  private lazyCache = new Map<DimensionId, LazyExoticComponent<ComponentType<DimensionComponentProps>>>();

  public registerNode(descriptor: DimensionDescriptor): void {
    this.nodes.set(descriptor.id, {
      ...descriptor,
      connections: [...new Set(descriptor.connections)],
    });
    this.lazyCache.delete(descriptor.id);

    if (!this.edges.has(descriptor.id)) {
      this.edges.set(descriptor.id, []);
    }

    if (descriptor.portalEdges) {
      for (const edge of descriptor.portalEdges) {
        this.addEdge(edge);
      }
    }
  }

  public unregisterNode(id: DimensionId): boolean {
    this.edges.delete(id);
    this.lazyCache.delete(id);
    for (const [sourceId, list] of this.edges.entries()) {
      this.edges.set(
        sourceId,
        list.filter((edge) => edge.to !== id),
      );
    }
    return this.nodes.delete(id);
  }

  public addEdge(edge: PortalEdge): void {
    if (edge.from === edge.to) {
      throw new Error(`Invalid self-referential portal edge on "${edge.from}".`);
    }

    const existing = this.edges.get(edge.from) ?? [];
    const deduped = existing.filter((item) => item.id !== edge.id);
    deduped.push(edge);
    this.edges.set(edge.from, deduped);

    const sourceNode = this.nodes.get(edge.from);
    if (sourceNode && !sourceNode.connections.includes(edge.to)) {
      sourceNode.connections.push(edge.to);
    }

    if (edge.bidirectional && this.nodes.has(edge.to)) {
      const reverseId = `${edge.id}--return`;
      const targetEdges = this.edges.get(edge.to) ?? [];
      if (!targetEdges.some((item) => item.from === edge.to && item.to === edge.from)) {
        this.addEdge({
          ...edge,
          id: reverseId,
          from: edge.to,
          to: edge.from,
          navigationKind: 'return',
          bidirectional: false,
        });
      }
    }
  }

  public hasNode(id: DimensionId): boolean {
    return this.nodes.has(id);
  }

  public getNode(id: DimensionId): DimensionDescriptor | undefined {
    return this.nodes.get(id);
  }

  public getAllNodes(): DimensionDescriptor[] {
    return Array.from(this.nodes.values());
  }

  public getNodeCount(): number {
    return this.nodes.size;
  }

  public getOutgoingEdges(id: DimensionId): PortalEdge[] {
    return this.edges.get(id) ?? [];
  }

  public getNeighbors(id: DimensionId): DimensionId[] {
    const node = this.nodes.get(id);
    const edgeTargets = (this.edges.get(id) ?? []).map((e) => e.to);
    return Array.from(new Set([...(node?.connections ?? []), ...edgeTargets])).filter((targetId) =>
      this.nodes.has(targetId),
    );
  }

  /**
   * Enforces strict destination validation:
   * - Destination node must exist
   * - No self-transitions
   * - Either an explicit outgoing connection exists OR it is a valid return hop
   */
  public canTraverse(fromId: DimensionId, toId: DimensionId, isReturn = false): boolean {
    if (!this.nodes.has(fromId) || !this.nodes.has(toId) || fromId === toId) {
      return false;
    }

    if (isReturn) {
      return true;
    }

    return this.getNeighbors(fromId).includes(toId);
  }

  /**
   * Breadth-first shortest path search across the dimension graph.
   */
  public findPathBFS(startId: DimensionId, targetId: DimensionId): DimensionId[] | null {
    if (!this.nodes.has(startId) || !this.nodes.has(targetId)) return null;
    if (startId === targetId) return [startId];

    const queue: DimensionId[][] = [[startId]];
    const visited = new Set<DimensionId>([startId]);

    while (queue.length > 0) {
      const path = queue.shift()!;
      const current = path[path.length - 1];

      for (const neighbor of this.getNeighbors(current)) {
        if (neighbor === targetId) {
          return [...path, neighbor];
        }
        if (!visited.has(neighbor)) {
          visited.add(neighbor);
          queue.push([...path, neighbor]);
        }
      }
    }

    return null;
  }

  public getLazyComponent(
    id: DimensionId,
  ): LazyExoticComponent<ComponentType<DimensionComponentProps>> {
    const cached = this.lazyCache.get(id);
    if (cached) return cached;

    const node = this.nodes.get(id);
    if (!node) {
      throw new Error(`Cannot load unregistered dimension "${id}".`);
    }

    const lazyComponent = lazy(node.load);
    this.lazyCache.set(id, lazyComponent);
    return lazyComponent;
  }
}
