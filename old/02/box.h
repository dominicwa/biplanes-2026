// box.h: interface for the box class.
//
//////////////////////////////////////////////////////////////////////

#if !defined(AFX_BOX_H__E53BA252_6EA0_4105_9407_DE26B9BFBDCE__INCLUDED_)
#define AFX_BOX_H__E53BA252_6EA0_4105_9407_DE26B9BFBDCE__INCLUDED_

#if _MSC_VER > 1000
#pragma once
#endif // _MSC_VER > 1000

#include "SDL.h"

class box  
{

public:

	box(SDL_Surface *surface);
	virtual ~box();

	void SetFillDetails(int r, int g, int b, unsigned int alpha_amount);
	void SetBorderDetails(int r, int g, int b, int size);

	void Draw(int x, int y, int w, int h);
	void Clear();

protected:

private:

	void RestoreOriginal();
	void BuildBox(int x, int y, int w, int h);
	void BackupDrawSurface();
	void DrawBox();
	void UpdateDrawSurface();

	SDL_Surface  *draw_surface;
	SDL_Surface	 *thebox;
	SDL_Surface  *original;

	SDL_Rect	 position;
	SDL_Rect	 fill_area;

	int			 fill_rgb[3];
	unsigned int alpha;
	int			 border_rgb[3];
	int			 border_size;

	bool		 box_built;

};

#endif // !defined(AFX_BOX_H__E53BA252_6EA0_4105_9407_DE26B9BFBDCE__INCLUDED_)
