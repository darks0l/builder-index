'use client';
import { useEffect, useRef, useState } from 'react';
import * as d3 from 'd3';
import { getCategoryColor, CATEGORIES, formatNumber } from '../lib/api';

const DARKSOL_CODE = 'bc_n0vop0yg';

export default function BubbleMap({ builders }) {
  const svgRef = useRef(null);
  const tooltipRef = useRef(null);
  const containerRef = useRef(null);
  const [hoveredBuilder, setHoveredBuilder] = useState(null);

  useEffect(() => {
    if (!builders || builders.length === 0 || !svgRef.current) return;

    const container = containerRef.current;
    const width = container.clientWidth;
    const height = 600;

    const svg = d3.select(svgRef.current)
      .attr('viewBox', `0 0 ${width} ${height}`)
      .attr('preserveAspectRatio', 'xMidYMid meet');

    svg.selectAll('*').remove();

    // Background gradient
    const defs = svg.append('defs');
    const gradient = defs.append('radialGradient')
      .attr('id', 'bg-gradient');
    gradient.append('stop').attr('offset', '0%').attr('stop-color', 'rgba(74, 142, 255, 0.05)');
    gradient.append('stop').attr('offset', '100%').attr('stop-color', 'transparent');
    svg.append('rect').attr('width', width).attr('height', height).attr('fill', 'url(#bg-gradient)');

    // Grid dots
    for (let x = 0; x < width; x += 40) {
      for (let y = 0; y < height; y += 40) {
        svg.append('circle')
          .attr('cx', x).attr('cy', y).attr('r', 0.5)
          .attr('fill', 'rgba(100, 140, 255, 0.08)');
      }
    }

    const maxTx = d3.max(builders, d => d.tx_count) || 1;
    const radiusScale = d3.scaleSqrt()
      .domain([0, maxTx])
      .range([8, Math.min(60, width / 10)]);

    const nodes = builders.map(b => ({
      ...b,
      r: radiusScale(b.tx_count),
      color: getCategoryColor(b.category || 'unknown'),
      isDarksol: b.code === DARKSOL_CODE,
    }));

    const simulation = d3.forceSimulation(nodes)
      .force('center', d3.forceCenter(width / 2, height / 2))
      .force('charge', d3.forceManyBody().strength(-2))
      .force('collision', d3.forceCollide(d => d.r + 3))
      .force('x', d3.forceX(width / 2).strength(0.05))
      .force('y', d3.forceY(height / 2).strength(0.05));

    const g = svg.append('g');

    // Zoom
    const zoom = d3.zoom()
      .scaleExtent([0.5, 4])
      .on('zoom', (event) => g.attr('transform', event.transform));
    svg.call(zoom);

    const bubbles = g.selectAll('.bubble')
      .data(nodes)
      .enter()
      .append('g')
      .attr('class', d => `bubble ${d.isDarksol ? 'darksol-bubble' : ''}`)
      .style('cursor', 'pointer');

    // Glow filter for darksol
    const glowFilter = defs.append('filter').attr('id', 'glow');
    glowFilter.append('feGaussianBlur').attr('stdDeviation', '4').attr('result', 'blur');
    glowFilter.append('feMerge').selectAll('feMergeNode')
      .data(['blur', 'SourceGraphic'])
      .enter()
      .append('feMergeNode')
      .attr('in', d => d);

    // Outer glow ring
    bubbles.append('circle')
      .attr('r', d => d.r + 2)
      .attr('fill', 'none')
      .attr('stroke', d => d.color)
      .attr('stroke-width', 1)
      .attr('opacity', 0.3);

    // Main bubble
    bubbles.append('circle')
      .attr('r', d => d.r)
      .attr('fill', d => {
        const c = d3.color(d.color);
        c.opacity = 0.2;
        return c.toString();
      })
      .attr('stroke', d => d.color)
      .attr('stroke-width', d => d.isDarksol ? 2.5 : 1.5)
      .attr('filter', d => d.isDarksol ? 'url(#glow)' : null);

    // Labels (only for bigger bubbles)
    bubbles.filter(d => d.r > 18).append('text')
      .attr('text-anchor', 'middle')
      .attr('dy', d => d.r > 30 ? '-0.3em' : '0.35em')
      .attr('font-family', "'Space Mono', monospace")
      .attr('font-size', d => Math.max(8, Math.min(d.r / 3, 12)))
      .attr('fill', '#fff')
      .attr('font-weight', 700)
      .text(d => d.project_name || d.code);

    // TX count under label for large bubbles
    bubbles.filter(d => d.r > 30).append('text')
      .attr('text-anchor', 'middle')
      .attr('dy', '1em')
      .attr('font-family', "'Space Mono', monospace")
      .attr('font-size', 9)
      .attr('fill', d => d.color)
      .attr('opacity', 0.8)
      .text(d => formatNumber(d.tx_count) + ' txs');

    // Pulse animation for active builders
    bubbles.filter(d => d.isDarksol).append('circle')
      .attr('r', d => d.r)
      .attr('fill', 'none')
      .attr('stroke', '#fbbf24')
      .attr('stroke-width', 1)
      .attr('opacity', 0)
      .append('animate')
        .attr('attributeName', 'r')
        .attr('from', d => d.r)
        .attr('to', d => d.r + 15)
        .attr('dur', '2s')
        .attr('repeatCount', 'indefinite')
      .select(function() { return this.parentNode; })
      .append('animate')
        .attr('attributeName', 'opacity')
        .attr('from', 0.6)
        .attr('to', 0)
        .attr('dur', '2s')
        .attr('repeatCount', 'indefinite');

    // Hover interactions
    bubbles
      .on('mouseenter', (event, d) => {
        setHoveredBuilder(d);
        const tooltip = tooltipRef.current;
        if (tooltip) {
          tooltip.style.display = 'block';
          tooltip.style.left = event.pageX + 15 + 'px';
          tooltip.style.top = event.pageY - 10 + 'px';
        }
        d3.select(event.currentTarget).select('circle:nth-child(2)')
          .transition().duration(200)
          .attr('r', d.r + 4);
      })
      .on('mousemove', (event) => {
        const tooltip = tooltipRef.current;
        if (tooltip) {
          tooltip.style.left = event.pageX + 15 + 'px';
          tooltip.style.top = event.pageY - 10 + 'px';
        }
      })
      .on('mouseleave', (event, d) => {
        setHoveredBuilder(null);
        const tooltip = tooltipRef.current;
        if (tooltip) tooltip.style.display = 'none';
        d3.select(event.currentTarget).select('circle:nth-child(2)')
          .transition().duration(200)
          .attr('r', d.r);
      })
      .on('click', (event, d) => {
        window.location.href = `/builder/${encodeURIComponent(d.code)}`;
      });

    // Drag
    bubbles.call(d3.drag()
      .on('start', (event, d) => {
        if (!event.active) simulation.alphaTarget(0.3).restart();
        d.fx = d.x; d.fy = d.y;
      })
      .on('drag', (event, d) => {
        d.fx = event.x; d.fy = event.y;
      })
      .on('end', (event, d) => {
        if (!event.active) simulation.alphaTarget(0);
        d.fx = null; d.fy = null;
      })
    );

    simulation.on('tick', () => {
      bubbles.attr('transform', d => `translate(${d.x},${d.y})`);
    });

    return () => simulation.stop();
  }, [builders]);

  return (
    <div className="bubble-container" ref={containerRef}>
      <svg ref={svgRef} className="bubble-canvas" />

      {/* Legend */}
      <div className="bubble-legend">
        {Object.entries(CATEGORIES).map(([key, { label, color }]) => (
          <div key={key} className="legend-item">
            <div className="legend-dot" style={{ background: color }} />
            {label}
          </div>
        ))}
      </div>

      {/* Tooltip */}
      <div ref={tooltipRef} className="bubble-tooltip">
        {hoveredBuilder && (
          <>
            <div className="tooltip-code">
              {hoveredBuilder.code}
              {hoveredBuilder.isDarksol && ' 🌑'}
            </div>
            {hoveredBuilder.project_name && (
              <div className="tooltip-project">{hoveredBuilder.project_name}</div>
            )}
            <div className="tooltip-row">
              <span>Transactions</span>
              <span>{formatNumber(hoveredBuilder.tx_count)}</span>
            </div>
            <div className="tooltip-row">
              <span>Category</span>
              <span>{hoveredBuilder.category || 'unknown'}</span>
            </div>
            <div className="tooltip-row">
              <span>First seen</span>
              <span>{new Date(hoveredBuilder.first_seen * 1000).toLocaleDateString()}</span>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
